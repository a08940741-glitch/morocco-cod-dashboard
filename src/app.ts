import Fastify, { type FastifyInstance, type FastifyRequest } from "fastify";
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { Readable } from "node:stream";
import { z, ZodError } from "zod";
import { type AppConfig, youCanIntegrationConfigured } from "./config.js";
import { AdminAccountStore, type AdminAccountRole } from "./admin-account.js";
import { dashboardHtml } from "./dashboard.js";
import { findProduct, hasAvailableStock, products } from "./catalog.js";
import { AppError } from "./errors.js";
import { MockClaudeProvider, MockWhatsAppAdapter } from "./mocks.js";
import { normalizeMoroccanPhone } from "./phone.js";
import { pwaIconFiles, serviceWorkerJs, webManifest } from "./pwa.js";
import {
  createAccountStore,
  orderStatuses,
  type Conversation,
  type LocalStore,
  type Order,
  type OrderStatus,
  type YouCanConnection,
} from "./store.js";
import {
  decryptTokens,
  encryptTokens,
  getYouCanOrderCreatedAt,
  mapYouCanOrder,
  YouCanApiError,
  YouCanClient,
  YouCanOrderMappingError,
  type YouCanSettings,
} from "./youcan.js";

const brandLogo = readFileSync(new URL("../public/brand-logo.jfif", import.meta.url));
const pwaIcons = new Map(pwaIconFiles.map((file) => [file, readFileSync(new URL(`../public/icons/${file}`, import.meta.url))]));

function isValidYouCanSignature(signature: string | undefined, body: Buffer, secret: string): boolean {
  if (!signature || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = createHmac("sha256", secret).update(body).digest();
  const received = Buffer.from(signature, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}

function readExternalOrderId(value: unknown): string | undefined {
  const parsed = z.object({ id: z.string().min(1).optional() }).safeParse(value);
  return parsed.success ? parsed.data.id : undefined;
}

function readWebhookStoreId(data: Record<string, unknown>): string | undefined {
  return typeof data.store_id === "string" && data.store_id.length > 0 ? data.store_id : undefined;
}

function hasDeliveredExternalStatus(order: Pick<Order, "externalStatus">): boolean {
  return [order.externalStatus?.shipping, order.externalStatus?.order]
    .some((value) => value?.toLowerCase() === "delivered");
}

const orderInputSchema = z.object({
  customerName: z.string().trim().min(1).max(100),
  phone: z.string().min(1),
  productId: z.string().min(1),
  quantity: z.number().int().min(1).max(10),
  address: z.string().trim().min(5).max(300),
});

const confirmationSchema = z.object({ confirmed: z.literal(true) });
const orderStatusSchema = z.object({ status: z.enum(orderStatuses) });
const conflictResolutionSchema = z.object({ resolution: z.literal("keep_local") });
const productStockSchema = z.object({ stock: z.number().int().min(0).max(5000) });
const loginSchema = z.object({
  username: z.string().trim().min(3).max(100),
  password: z.string().min(12).max(200),
});
const registrationSchema = loginSchema.extend({
  fullName: z.string().trim().min(2).max(100),
  email: z.email().trim().max(254),
  phone: z.string().trim().min(1).max(30),
  storeName: z.string().trim().min(2).max(100),
});
const registrationUsernameSchema = z.object({ username: z.string().trim().min(3).max(100) });
const conversationInputSchema = z.object({ phone: z.string().min(1) });
const messageInputSchema = z.object({ text: z.string().trim().min(1).max(2000) });
const handoffInputSchema = z.object({ reason: z.string().trim().min(1).max(300) });
const replyInputSchema = z.object({ text: z.string().trim().min(1).max(2000) });
const youCanCallbackSchema = z.object({
  code: z.string().optional(),
  state: z.string().min(32).max(128),
  error: z.string().optional(),
});
const youCanWebhookSchema = z.object({
  event_name: z.enum(["order.created", "order.updated", "order.paid", "app.uninstalled"]),
  data: z.record(z.string(), z.unknown()),
});
const sessionCookieName = "darija_desk_session";
const sessionDurationMs = 8 * 60 * 60 * 1000;
const loginWindowMs = 15 * 60 * 1000;
const maxLoginAttempts = 5;
const oauthStateLifetimeMs = 10 * 60 * 1000;
const webhookRetryLimit = 5;
interface LoginAttempts {
  count: number;
  resetAt: number;
}

interface UserSession {
  expiresAt: number;
  accountKey: string;
  role: AdminAccountRole;
}

interface AccountRequestContext {
  store: LocalStore;
  session: UserSession;
  accountKey: string;
}

export interface AppDependencies {
  whatsapp: MockWhatsAppAdapter;
  claude: MockClaudeProvider;
  storeFactory?: (accountKey: string) => LocalStore;
  youcanFetch?: typeof fetch;
}

export function createApp(
  config: AppConfig,
  dependencies: AppDependencies = {
    whatsapp: new MockWhatsAppAdapter(),
    claude: new MockClaudeProvider(),
  },
): FastifyInstance {
  const app = Fastify({
    logger: { level: config.LOG_LEVEL },
  });
  const accountStore = new AdminAccountStore(`${config.LOCAL_DATA_FILE}.admin-account.json`);
  const sessions = new Map<string, UserSession>();
  const accountStores = new Map<string, LocalStore>();
  const requestContexts = new WeakMap<FastifyRequest, AccountRequestContext>();
  const oauthStates = new Map<string, { accountKey: string; createdAt: number }>();
  const processingWebhookAccounts = new Set<string>();
  const scheduledWebhookAccounts = new Set<string>();
  const syncingYouCanAccounts = new Set<string>();
  const refreshingYouCanTokens = new Map<string, Promise<string>>();
  const youCanSettings: YouCanSettings | undefined = youCanIntegrationConfigured(config)
    ? {
      clientId: config.YOUCAN_CLIENT_ID ?? "",
      clientSecret: config.YOUCAN_CLIENT_SECRET ?? "",
      publicAppUrl: config.PUBLIC_APP_URL ?? "",
      tokenEncryptionKey: config.YOUCAN_TOKEN_ENCRYPTION_KEY ?? "",
    }
    : undefined;
  const youCanClient = youCanSettings
    ? new YouCanClient(youCanSettings, dependencies.youcanFetch ?? fetch)
    : undefined;
  const createStore = dependencies.storeFactory ?? ((accountKey: string) => createAccountStore(
    config.NODE_ENV,
    config.LOCAL_DATA_FILE,
    accountKey,
    accountStore.firstAccountUsername,
  ));
  const loginAttempts = new Map<string, LoginAttempts>();
  const registrationAttempts = new Map<string, LoginAttempts>();

  function storeForAccount(accountKey: string): LocalStore {
    let store = accountStores.get(accountKey);
    if (!store) {
      store = createStore(accountKey);
      accountStores.set(accountKey, store);
    }
    return store;
  }

  function storeForRequest(request: FastifyRequest): LocalStore {
    const context = requestContexts.get(request);
    if (!context) throw new Error("Authenticated request is missing its account context.");
    return context.store;
  }

  function contextForRequest(request: FastifyRequest): AccountRequestContext {
    const context = requestContexts.get(request);
    if (!context) throw new Error("Authenticated request is missing its account context.");
    return context;
  }

  function requireYouCanClient(): YouCanClient {
    if (!youCanClient) {
      throw new AppError("إعداد اتصال YouCan غير مكتمل على الخادم.", 503, "YOUCAN_NOT_CONFIGURED");
    }
    return youCanClient;
  }

  function requireYouCanEncryptionKey(): string {
    if (!youCanSettings?.tokenEncryptionKey) {
      throw new AppError("مفتاح تشفير رموز YouCan غير مضبوط.", 503, "YOUCAN_ENCRYPTION_NOT_CONFIGURED");
    }
    return youCanSettings.tokenEncryptionKey;
  }

  async function accessTokenForStore(store: LocalStore): Promise<string> {
    const connection = store.youcanConnection;
    if (!connection) throw new AppError("متجر YouCan غير متصل.", 409, "YOUCAN_NOT_CONNECTED");
    const tokens = decryptTokens(connection.encryptedTokens, requireYouCanEncryptionKey());
    if (tokens.expiresAt > Date.now() + 60_000) return tokens.accessToken;
    const currentRefresh = refreshingYouCanTokens.get(connection.storeId);
    if (currentRefresh) return currentRefresh;
    const refresh = (async () => {
      const refreshed = await requireYouCanClient().refreshTokens(tokens.refreshToken);
      connection.encryptedTokens = encryptTokens(refreshed, requireYouCanEncryptionKey());
      connection.accessTokenExpiresAt = refreshed.expiresAt;
      store.save();
      return refreshed.accessToken;
    })();
    refreshingYouCanTokens.set(connection.storeId, refresh);
    try {
      return await refresh;
    } finally {
      if (refreshingYouCanTokens.get(connection.storeId) === refresh) {
        refreshingYouCanTokens.delete(connection.storeId);
      }
    }
  }

  function syncError(error: unknown): { code: string; message: string } {
    if (error instanceof YouCanApiError) {
      if (error.code === "TOKEN_DECRYPTION_FAILED") {
        return { code: error.code, message: "تعذر فك تشفير بيانات الربط؛ أعد ربط متجر YouCan." };
      }
      if (error.statusCode === 401) {
        return { code: error.code, message: "رفض YouCan صلاحية الاتصال؛ أعد ربط المتجر." };
      }
      if (error.statusCode === 403) {
        return { code: error.code, message: "الصلاحية المطلوبة غير ممنوحة في YouCan." };
      }
      if (error.statusCode === 429) {
        return { code: error.code, message: "بلغ اتصال YouCan حد الطلبات المؤقت؛ أعد المحاولة لاحقًا." };
      }
      return { code: error.code, message: "تعذر إكمال المزامنة مع YouCan." };
    }
    if (error instanceof YouCanOrderMappingError) {
      const messages: Record<string, string> = {
        INVALID_ORDER_PAYLOAD: "بيانات الطلب المستورد غير مكتملة أو غير صالحة.",
        UNSUPPORTED_ORDER_CURRENCY: "تم تخطي طلب لأن عملته ليست MAD.",
        INVALID_ORDER_CREATED_AT: "تعذر قراءة تاريخ إنشاء الطلب.",
        MISSING_CUSTOMER_NAME: "تم تخطي طلب لغياب اسم العميل.",
        MISSING_CUSTOMER_PHONE: "تم تخطي طلب لغياب هاتف العميل.",
        INVALID_CUSTOMER_PHONE: "تم تخطي طلب لأن هاتف العميل ليس رقمًا مغربيًا صالحًا.",
        MISSING_CUSTOMER_ADDRESS: "تم تخطي طلب لغياب عنوان التوصيل.",
        MISSING_PRODUCT_NAME: "تم تخطي طلب لغياب اسم أحد المنتجات.",
      };
      return { code: error.code, message: messages[error.code] ?? "تم تخطي طلب لبيانات غير صالحة." };
    }
    return { code: "YOUCAN_SYNC_FAILED", message: "تعذر إكمال المزامنة مع YouCan." };
  }

  function recordYouCanError(
    store: LocalStore,
    error: unknown,
    externalId?: string,
    countAsFailure = true,
  ): void {
    const connection = store.youcanConnection;
    if (!connection) return;
    const normalized = syncError(error);
    connection.sync.lastAttemptAt = new Date().toISOString();
    if (countAsFailure) connection.sync.counts.failed += 1;
    connection.sync.errors.unshift({
      at: connection.sync.lastAttemptAt,
      code: normalized.code,
      message: normalized.message,
      ...(externalId ? { externalId } : {}),
    });
    connection.sync.errors = connection.sync.errors.slice(0, 10);
    store.save();
  }

  function importedOrderResult(store: LocalStore, incoming: Order): "imported" | "updated" | "skipped" {
    if (!incoming.externalId) throw new Error("Mapped YouCan order is missing its external ID.");
    const existing = [...store.orders.values()].find((order) =>
      order.source === "youcan" && order.externalId === incoming.externalId
    );
    if (!existing) {
      store.orders.set(incoming.id, incoming);
      return "imported";
    }
    const remoteChanged = existing.externalFingerprint !== incoming.externalFingerprint
      || existing.externalUpdatedAt !== incoming.externalUpdatedAt;
    if (remoteChanged) {
      existing.dataConflict = existing.externalDataFingerprint !== incoming.externalDataFingerprint;
      existing.externalSnapshot = incoming.externalSnapshot;
      existing.externalDataFingerprint = incoming.externalDataFingerprint;
      existing.externalStatus = incoming.externalStatus;
      existing.suggestedStatus = incoming.suggestedStatus;
      existing.externalCreatedAt = incoming.externalCreatedAt;
      existing.externalUpdatedAt = incoming.externalUpdatedAt;
      existing.externalFingerprint = incoming.externalFingerprint;
      existing.resolvedExternalFingerprint = undefined;
      existing.statusConflict = (incoming.suggestedStatus !== existing.status
        || hasDeliveredExternalStatus(incoming)) && incoming.statusConflict === true;
      return "updated";
    }
    if (incoming.suggestedStatus !== existing.status
      && existing.resolvedExternalFingerprint !== existing.externalFingerprint) {
      existing.statusConflict = true;
    }
    return "skipped";
  }

  function findStoreForYouCanId(storeId: string): { accountKey: string; store: LocalStore } | undefined {
    for (const account of accountStore.listStores()) {
      const accountKey = account.username.toLocaleLowerCase();
      const store = storeForAccount(accountKey);
      if (store.youcanConnection?.storeId === storeId) return { accountKey, store };
    }
    return undefined;
  }

  function scheduleWebhookProcessing(accountKey: string, delayMs = 0): void {
    if (scheduledWebhookAccounts.has(accountKey)) return;
    scheduledWebhookAccounts.add(accountKey);
    const timer = setTimeout(() => {
      scheduledWebhookAccounts.delete(accountKey);
      void processPendingWebhookEvents(accountKey).catch((error: unknown) => {
        const code = error instanceof Error ? error.name : "UNKNOWN";
        app.log.error({ code }, "YouCan webhook queue processing failed");
      });
    }, delayMs);
    timer.unref();
  }

  async function processPendingWebhookEvents(accountKey: string): Promise<void> {
    if (processingWebhookAccounts.has(accountKey)) return;
    processingWebhookAccounts.add(accountKey);
    try {
      const store = storeForAccount(accountKey);
      while (store.youcanConnection?.pendingEvents.length) {
        const connection = store.youcanConnection;
        const event = connection.pendingEvents[0];
        if (!event || event.attempts >= 5) break;
        event.attempts += 1;
        store.save();
        try {
          const accessToken = await accessTokenForStore(store);
          const rawOrder = await requireYouCanClient().getOrder(accessToken, event.orderId);
          const createdAt = getYouCanOrderCreatedAt(rawOrder);
          if (!createdAt || !Number.isFinite(Date.parse(createdAt))) {
            throw new YouCanOrderMappingError("INVALID_ORDER_CREATED_AT");
          }
          if (Date.parse(createdAt) < Date.parse(connection.connectedAt)) {
            connection.pendingEvents.shift();
            connection.processedDeliveryIds.push(event.deliveryId);
            connection.processedDeliveryIds = connection.processedDeliveryIds.slice(-500);
            store.save();
            continue;
          }
          const imported = mapYouCanOrder(rawOrder);
          const result = importedOrderResult(store, imported);
          connection.sync.counts[result] += 1;
          connection.sync.lastAttemptAt = new Date().toISOString();
          connection.sync.lastSuccessAt = connection.sync.lastAttemptAt;
          connection.pendingEvents.shift();
          connection.processedDeliveryIds.push(event.deliveryId);
          connection.processedDeliveryIds = connection.processedDeliveryIds.slice(-500);
          store.save();
        } catch (error) {
          recordYouCanError(store, error, event.orderId);
          if (event.attempts < 5) scheduleWebhookProcessing(accountKey, 30_000 * (2 ** (event.attempts - 1)));
          break;
        }
      }
    } finally {
      processingWebhookAccounts.delete(accountKey);
    }
  }

  async function runYouCanSync(accountKey: string): Promise<YouCanConnection["sync"]> {
    if (syncingYouCanAccounts.has(accountKey)) {
      throw new AppError("المزامنة قيد التنفيذ بالفعل.", 409, "YOUCAN_SYNC_IN_PROGRESS");
    }
    const store = storeForAccount(accountKey);
    const connection = store.youcanConnection;
    if (!connection) throw new AppError("متجر YouCan غير متصل.", 409, "YOUCAN_NOT_CONNECTED");
    const client = requireYouCanClient();
    syncingYouCanAccounts.add(accountKey);
    connection.sync.counts = { imported: 0, updated: 0, skipped: 0, failed: 0 };
    connection.sync.lastAttemptAt = new Date().toISOString();
    store.save();
    try {
      const accessToken = await accessTokenForStore(store);
      const connectedAt = Date.parse(connection.connectedAt);
      let totalPages = 1;
      let reachedConnectionBoundary = false;
      for (let pageNumber = 1; pageNumber <= totalPages; pageNumber += 1) {
        const page = await client.listOrders(accessToken, pageNumber);
        if (page.currentPage !== pageNumber) {
          throw new YouCanApiError("API_PAGINATION_INCONSISTENT");
        }
        if (pageNumber === 1) totalPages = page.totalPages;
        for (const rawOrder of page.orders) {
          const createdAt = getYouCanOrderCreatedAt(rawOrder);
          if (!createdAt || !Number.isFinite(Date.parse(createdAt))) {
            recordYouCanError(store, new YouCanOrderMappingError("INVALID_ORDER_CREATED_AT"));
            continue;
          }
          if (Date.parse(createdAt) < connectedAt) {
            reachedConnectionBoundary = true;
            break;
          }
          try {
            const mapped = mapYouCanOrder(rawOrder);
            const result = importedOrderResult(store, mapped);
            connection.sync.counts[result] += 1;
          } catch (error) {
            if (!(error instanceof YouCanOrderMappingError)) throw error;
            recordYouCanError(store, error, readExternalOrderId(rawOrder));
          }
        }
        store.save();
        if (reachedConnectionBoundary || pageNumber >= totalPages) break;
      }
      connection.sync.lastSuccessAt = new Date().toISOString();
      store.save();
      return connection.sync;
    } catch (error) {
      recordYouCanError(store, error);
      throw error;
    } finally {
      syncingYouCanAccounts.delete(accountKey);
    }
  }

  function productsForAccount(store: LocalStore) {
    return products.map((product) => ({
      ...product,
      stock: store.productStocks.get(product.id) ?? product.stock,
    }));
  }

  function productForAccount(store: LocalStore, productId: string) {
    const product = products.find((candidate) => candidate.id === productId);
    return product
      ? { ...product, stock: store.productStocks.get(product.id) ?? product.stock }
      : undefined;
  }

  function getSessionToken(cookieHeader: string | undefined): string | undefined {
    const cookie = cookieHeader?.split(";").map((part) => part.trim())
      .find((part) => part.startsWith(`${sessionCookieName}=`));
    const token = cookie?.slice(sessionCookieName.length + 1);
    if (!token) return undefined;
    const [sessionId, signature] = token.split(".");
    if (!sessionId || !signature || !/^[a-f0-9]{64}$/.test(sessionId) || !/^[a-f0-9]{64}$/.test(signature)) {
      return undefined;
    }
    const expected = createHmac("sha256", config.SESSION_SECRET).update(sessionId).digest();
    const supplied = Buffer.from(signature, "hex");
    return timingSafeEqual(expected, supplied) ? sessionId : undefined;
  }

  function sessionCookie(token: string, maxAge: number): string {
    const secure = config.NODE_ENV === "production" ? "; Secure" : "";
    return `${sessionCookieName}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
  }

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ZodError) {
      request.log.warn({ err: error }, "Request validation failed");
      return reply.code(400).send({
        error: "Validation failed",
        code: "VALIDATION_ERROR",
        details: error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      });
    }
    if (error instanceof AppError) {
      request.log.info({ code: error.code }, error.message);
      return reply.code(error.statusCode).send({ error: error.message, code: error.code });
    }
    if (error instanceof YouCanApiError) {
      request.log.warn({ code: error.code, statusCode: error.statusCode }, "YouCan API request failed");
      return reply.code(error.statusCode === 429 ? 503 : 502).send({
        error: "تعذر الاتصال بواجهة YouCan. تحقق من الإعدادات ثم أعد المحاولة.",
        code: error.code,
      });
    }
    request.log.error({ err: error }, "Unhandled request error");
    return reply.code(500).send({ error: "Internal server error", code: "INTERNAL_ERROR" });
  });

  app.addHook("preHandler", async (request, reply) => {
    const publicRoutes = new Set([
      "GET /health",
      "GET /",
      "GET /manifest.webmanifest",
      "GET /sw.js",
      "GET /icons/:file",
      "GET /auth/session",
      "GET /auth/setup",
      "POST /auth/login",
      "POST /auth/registration",
      "POST /auth/logout",
      "GET /integrations/youcan/callback",
      "POST /integrations/youcan/webhook",
    ]);
    if (publicRoutes.has(`${request.method} ${request.routeOptions.url}`)) {
      return;
    }

    const token = getSessionToken(request.headers.cookie);
    const session = token ? sessions.get(token) : undefined;
    if (!token || !session || session.expiresAt <= Date.now()) {
      if (token) sessions.delete(token);
      return reply.code(401).send({ error: "Authentication required.", code: "UNAUTHENTICATED" });
    }
    const requestedStore = request.headers["x-store-account"];
    let accountKey = session.accountKey;
    if (requestedStore !== undefined) {
      if (session.role !== "owner") {
        return reply.code(403).send({ error: "Only the site owner can switch stores.", code: "STORE_ACCESS_DENIED" });
      }
      if (Array.isArray(requestedStore)) {
        return reply.code(400).send({ error: "Invalid store selection.", code: "INVALID_STORE" });
      }
      // The dashboard percent-encodes the store name: HTTP headers cannot carry Arabic (non-Latin-1) usernames.
      let decodedStore: string;
      try {
        decodedStore = decodeURIComponent(requestedStore);
      } catch {
        return reply.code(400).send({ error: "Invalid store selection.", code: "INVALID_STORE" });
      }
      const canonicalUsername = accountStore.getUsername(decodedStore);
      if (!canonicalUsername) {
        return reply.code(404).send({ error: "Store not found.", code: "STORE_NOT_FOUND" });
      }
      accountKey = canonicalUsername.toLocaleLowerCase();
    }
    requestContexts.set(request, { store: storeForAccount(accountKey), session, accountKey });
  });

  app.get("/health", async () => ({ status: "ok" }));

  app.get("/brand-logo.jfif", async (_request, reply) => reply
    .header("cache-control", "public, max-age=86400")
    .type("image/jpeg")
    .send(brandLogo));

  app.get("/manifest.webmanifest", async (_request, reply) => reply
    .header("cache-control", "no-cache")
    .type("application/manifest+json; charset=utf-8")
    .send(JSON.stringify(webManifest)));

  app.get("/sw.js", async (_request, reply) => reply
    .header("cache-control", "no-cache")
    .header("service-worker-allowed", "/")
    .type("text/javascript; charset=utf-8")
    .send(serviceWorkerJs));

  app.get<{ Params: { file: string } }>("/icons/:file", async (request, reply) => {
    const icon = pwaIcons.get(request.params.file as (typeof pwaIconFiles)[number]);
    if (!icon) return reply.code(404).send({ error: "Not found", code: "NOT_FOUND" });
    const type = request.params.file.endsWith(".svg") ? "image/svg+xml" : "image/png";
    return reply.header("cache-control", "public, max-age=86400").type(type).send(icon);
  });

  app.get("/", async (_request, reply) => reply
    .header("cache-control", "no-store")
    .type("text/html; charset=utf-8")
    .send(dashboardHtml));

  app.get("/auth/session", async (request) => {
    const token = getSessionToken(request.headers.cookie);
    const session = token ? sessions.get(token) : undefined;
    if (!session || session.expiresAt <= Date.now()) return { authenticated: false };
    return {
      authenticated: true,
      role: session.role,
      username: accountStore.getUsername(session.accountKey),
    };
  });

  app.get("/auth/setup", async () => ({
    setupRequired: !accountStore.isConfigured,
    registrationEnabled: true,
  }));

  app.get("/auth/stores", async (request, reply) => {
    const { session } = contextForRequest(request);
    if (session.role !== "owner") {
      return reply.code(403).send({ error: "Only the site owner can list stores.", code: "STORE_ACCESS_DENIED" });
    }
    return { stores: accountStore.listStores() };
  });

  app.get("/auth/registrations/pending", async (request, reply) => {
    const { session } = contextForRequest(request);
    if (session.role !== "owner") {
      return reply.code(403).send({ error: "Only the site owner can review registrations.", code: "STORE_ACCESS_DENIED" });
    }
    return reply
      .header("cache-control", "no-store")
      .send({ registrations: accountStore.listPendingRegistrations() });
  });

  app.post("/auth/registrations/approve", async (request, reply) => {
    const { session } = contextForRequest(request);
    if (session.role !== "owner") {
      return reply.code(403).send({ error: "Only the site owner can approve registrations.", code: "STORE_ACCESS_DENIED" });
    }
    const { username } = registrationUsernameSchema.parse(request.body);
    if (!accountStore.approve(username)) {
      return reply.code(404).send({ error: "Pending registration not found.", code: "REGISTRATION_NOT_FOUND" });
    }
    return { approved: true };
  });

  app.post("/auth/registrations/reject", async (request, reply) => {
    const { session } = contextForRequest(request);
    if (session.role !== "owner") {
      return reply.code(403).send({ error: "Only the site owner can reject registrations.", code: "STORE_ACCESS_DENIED" });
    }
    const { username } = registrationUsernameSchema.parse(request.body);
    if (!accountStore.reject(username)) {
      return reply.code(404).send({ error: "Pending registration not found.", code: "REGISTRATION_NOT_FOUND" });
    }
    return { rejected: true };
  });

  app.post("/auth/registration", async (request, reply) => {
    const input = registrationSchema.parse(request.body);
    const phone = normalizeMoroccanPhone(input.phone);
    const now = Date.now();
    const attempts = registrationAttempts.get(request.ip);
    if (attempts && attempts.resetAt <= now) {
      registrationAttempts.delete(request.ip);
    } else if (attempts && attempts.count >= maxLoginAttempts) {
      return reply.code(429).send({ error: "Too many registration attempts. Try again later.", code: "REGISTRATION_RATE_LIMITED" });
    }

    registrationAttempts.set(request.ip, {
      count: attempts && attempts.resetAt > now ? attempts.count + 1 : 1,
      resetAt: attempts && attempts.resetAt > now ? attempts.resetAt : now + loginWindowMs,
    });

    const profile = {
      username: input.username,
      fullName: input.fullName,
      email: input.email.toLocaleLowerCase(),
      phone,
      storeName: input.storeName,
    };
    if (accountStore.isTaken(profile.username, profile.email)) {
      return reply.code(409).send({ error: "That username or email is already registered.", code: "ACCOUNT_ALREADY_EXISTS" });
    }

    const result = accountStore.create(profile, input.password);
    if (!result) {
      return reply.code(409).send({ error: "That username or email is already registered.", code: "ACCOUNT_ALREADY_EXISTS" });
    }
    if (result === "pending") {
      return reply
        .header("cache-control", "no-store")
        .code(202)
        .send({ pendingApproval: true });
    }

    const sessionId = randomBytes(32).toString("hex");
    const signature = createHmac("sha256", config.SESSION_SECRET).update(sessionId).digest("hex");
    const accountKey = profile.username.toLocaleLowerCase();
    const role = accountStore.getRole(accountKey);
    if (!role) throw new Error("The newly created owner account is missing its role.");
    sessions.set(sessionId, {
      expiresAt: Date.now() + sessionDurationMs,
      accountKey,
      role,
    });
    loginAttempts.delete(request.ip);
    return reply
      .header("set-cookie", sessionCookie(`${sessionId}.${signature}`, sessionDurationMs / 1000))
      .header("cache-control", "no-store")
      .code(201)
      .send({ authenticated: true });
  });

  app.post("/auth/login", async (request, reply) => {
    const input = loginSchema.parse(request.body);
    const now = Date.now();
    const attempts = loginAttempts.get(request.ip);
    if (attempts && attempts.resetAt <= now) {
      loginAttempts.delete(request.ip);
    } else if (attempts && attempts.count >= maxLoginAttempts) {
      return reply.code(429).send({ error: "Too many login attempts. Try again later.", code: "LOGIN_RATE_LIMITED" });
    }

    if (!accountStore.isConfigured) {
      return reply.code(409).send({ error: "Create the administrator account first.", code: "ACCOUNT_SETUP_REQUIRED" });
    }

    if (!accountStore.verify(input.username, input.password)) {
      const current = loginAttempts.get(request.ip);
      loginAttempts.set(request.ip, {
        count: current && current.resetAt > now ? current.count + 1 : 1,
        resetAt: current && current.resetAt > now ? current.resetAt : now + loginWindowMs,
      });
      return reply.code(401).send({ error: "Invalid username or password.", code: "INVALID_CREDENTIALS" });
    }

    loginAttempts.delete(request.ip);
    if (accountStore.getStatus(input.username) === "pending") {
      return reply.code(403).send({
        error: "حسابك بانتظار موافقة مالك الموقع.",
        code: "ACCOUNT_PENDING_APPROVAL",
      });
    }
    for (const [sessionId, session] of sessions) {
      if (session.expiresAt <= now) sessions.delete(sessionId);
    }
    const sessionId = randomBytes(32).toString("hex");
    const signature = createHmac("sha256", config.SESSION_SECRET).update(sessionId).digest("hex");
    const accountKey = input.username.toLocaleLowerCase();
    const role = accountStore.getRole(accountKey);
    if (!role) throw new Error("The authenticated account is missing its role.");
    sessions.set(sessionId, {
      expiresAt: now + sessionDurationMs,
      accountKey,
      role,
    });
    return reply
      .header("set-cookie", sessionCookie(`${sessionId}.${signature}`, sessionDurationMs / 1000))
      .header("cache-control", "no-store")
      .send({ authenticated: true });
  });

  app.post("/auth/logout", async (request, reply) => {
    const token = getSessionToken(request.headers.cookie);
    if (token) sessions.delete(token);
    return reply
      .header("set-cookie", sessionCookie("", 0))
      .header("cache-control", "no-store")
      .send({ authenticated: false });
  });

  app.get("/products", async (request) => ({ products: productsForAccount(storeForRequest(request)) }));

  app.get("/orders", async (request) => ({ orders: [...storeForRequest(request).orders.values()] }));

  app.get("/integrations/youcan/status", async (request, reply) => {
    const connection = storeForRequest(request).youcanConnection;
    return reply.header("cache-control", "no-store").send({
      configured: Boolean(youCanClient),
      connected: Boolean(connection),
      store: connection
        ? { name: connection.storeName, slug: connection.storeSlug, domain: connection.storeDomain }
        : null,
      sync: connection?.sync ?? null,
      webhooks: connection?.webhookSubscriptions.map(({ event }) => event) ?? [],
      pendingEvents: connection?.pendingEvents.length ?? 0,
    });
  });

  app.post("/integrations/youcan/connect", async (request, reply) => {
    const client = requireYouCanClient();
    const { accountKey } = contextForRequest(request);
    const now = Date.now();
    for (const [state, value] of oauthStates) {
      if (value.createdAt + oauthStateLifetimeMs <= now) oauthStates.delete(state);
    }
    const state = randomBytes(32).toString("hex");
    oauthStates.set(state, { accountKey, createdAt: now });
    return reply
      .header("cache-control", "no-store")
      .send({ authorizationUrl: client.authorizationUrl(state) });
  });

  app.get("/integrations/youcan/callback", async (request, reply) => {
    const query = youCanCallbackSchema.safeParse(request.query);
    if (!query.success) {
      return reply.redirect("/?youcan=invalid#youcan-integration");
    }
    const pending = oauthStates.get(query.data.state);
    oauthStates.delete(query.data.state);
    if (!pending || pending.createdAt + oauthStateLifetimeMs <= Date.now()) {
      return reply.redirect("/?youcan=expired#youcan-integration");
    }
    if (query.data.error || !query.data.code) {
      return reply.redirect("/?youcan=denied#youcan-integration");
    }
    const client = requireYouCanClient();
    const accountUsername = accountStore.getUsername(pending.accountKey);
    if (!accountUsername || accountStore.getStatus(pending.accountKey) !== "approved") {
      return reply.redirect("/?youcan=account#youcan-integration");
    }

    let tokens;
    let details;
    try {
      tokens = await client.exchangeCode(query.data.code);
      details = await client.getStore(tokens.accessToken);
    } catch (error) {
      if (!(error instanceof YouCanApiError)) throw error;
      request.log.warn({ code: error.code, statusCode: error.statusCode }, "YouCan OAuth exchange failed");
      return reply.redirect("/?youcan=failed#youcan-integration");
    }

    const accountKey = accountUsername.toLocaleLowerCase();
    const accountLocalStore = storeForAccount(accountKey);
    const previousConnection = accountLocalStore.youcanConnection;
    if (previousConnection && previousConnection.storeId !== details.id) {
      return reply.redirect("/?youcan=disconnect-first#youcan-integration");
    }
    const linkedElsewhere = accountStore.listStores().some((account) => {
      const otherKey = account.username.toLocaleLowerCase();
      return otherKey !== accountKey && storeForAccount(otherKey).youcanConnection?.storeId === details.id;
    });
    if (linkedElsewhere) {
      return reply.redirect("/?youcan=already-linked#youcan-integration");
    }

    const connection: YouCanConnection = {
      storeId: details.id,
      storeSlug: details.slug,
      storeName: details.name,
      storeDomain: details.domain,
      connectedAt: previousConnection?.connectedAt ?? new Date(pending.createdAt).toISOString(),
      encryptedTokens: encryptTokens(tokens, requireYouCanEncryptionKey()),
      accessTokenExpiresAt: tokens.expiresAt,
      webhookSubscriptions: previousConnection?.webhookSubscriptions ?? [],
      sync: previousConnection?.sync ?? {
        counts: { imported: 0, updated: 0, skipped: 0, failed: 0 },
        errors: [],
      },
      processedDeliveryIds: previousConnection?.processedDeliveryIds ?? [],
      pendingEvents: previousConnection?.pendingEvents ?? [],
    };
    accountLocalStore.youcanConnection = connection;
    accountLocalStore.save();

    const targetUrl = new URL("/integrations/youcan/webhook", youCanSettings?.publicAppUrl).toString();
    for (const event of ["order.created", "order.updated", "order.paid", "app.uninstalled"]) {
      if (connection.webhookSubscriptions.some((subscription) => subscription.event === event)) continue;
      try {
        const subscriptionId = await client.subscribe(tokens.accessToken, targetUrl, event);
        const existing = connection.webhookSubscriptions.find((subscription) => subscription.event === event);
        if (existing) existing.id = subscriptionId;
        else connection.webhookSubscriptions.push({ event, id: subscriptionId });
        accountLocalStore.save();
      } catch (error) {
        if (!(error instanceof YouCanApiError)) throw error;
        recordYouCanError(accountLocalStore, error, undefined, false);
        request.log.warn({ code: error.code, statusCode: error.statusCode }, "YouCan webhook subscription failed");
      }
    }
    return reply.redirect("/?youcan=connected#youcan-integration");
  });

  app.post("/integrations/youcan/sync", async (request) => {
    const { accountKey } = contextForRequest(request);
    return { sync: await runYouCanSync(accountKey) };
  });

  app.post("/integrations/youcan/retry", async (request) => {
    const { accountKey, store } = contextForRequest(request);
    const connection = store.youcanConnection;
    if (!connection) throw new AppError("متجر YouCan غير متصل.", 409, "YOUCAN_NOT_CONNECTED");
    for (const event of connection.pendingEvents) event.attempts = 0;
    store.save();
    scheduleWebhookProcessing(accountKey);
    return { queued: connection.pendingEvents.length };
  });

  app.post("/integrations/youcan/disconnect", async (request) => {
    const store = storeForRequest(request);
    const connection = store.youcanConnection;
    if (!connection) throw new AppError("متجر YouCan غير متصل.", 409, "YOUCAN_NOT_CONNECTED");
    const accessToken = await accessTokenForStore(store);
    const client = requireYouCanClient();
    for (const subscription of connection.webhookSubscriptions) {
      try {
        await client.unsubscribe(accessToken, subscription.id);
      } catch (error) {
        if (!(error instanceof YouCanApiError) || error.statusCode !== 404) throw error;
      }
    }
    store.youcanConnection = null;
    store.save();
    return { disconnected: true };
  });

  app.post<{ Params: { orderId: string } }>("/orders/:orderId/sync-conflict/resolve", async (request) => {
    const store = storeForRequest(request);
    const { resolution } = conflictResolutionSchema.parse(request.body);
    const order = store.orders.get(request.params.orderId);
    if (!order || order.source !== "youcan" || (!order.statusConflict && !order.dataConflict)) {
      throw new AppError("لم يعد هناك تعارض لمراجعته.", 404, "ORDER_CONFLICT_NOT_FOUND");
    }
    if (resolution !== "keep_local") {
      throw new AppError("اختر طريقة صريحة لحل التعارض.", 400, "INVALID_CONFLICT_RESOLUTION");
    }
    order.statusConflict = false;
    order.dataConflict = false;
    order.resolvedExternalFingerprint = order.externalFingerprint;
    store.save();
    return { order };
  });

  app.post("/integrations/youcan/webhook", {
    preParsing: async (request, _reply, payload) => {
      if (!youCanSettings) {
        throw new AppError("اتصال YouCan غير مضبوط.", 503, "YOUCAN_NOT_CONFIGURED");
      }
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of payload) {
        const part = Buffer.from(chunk);
        size += part.length;
        if (size > 1_048_576) {
          throw new AppError("Webhook request is too large.", 413, "WEBHOOK_TOO_LARGE");
        }
        chunks.push(part);
      }
      const rawBody = Buffer.concat(chunks);
      if (!isValidYouCanSignature(
        typeof request.headers["x-youcan-signature"] === "string"
          ? request.headers["x-youcan-signature"]
          : undefined,
        rawBody,
        youCanSettings.clientSecret,
      )) {
        throw new AppError("توقيع YouCan غير صالح.", 401, "INVALID_WEBHOOK_SIGNATURE");
      }
      const replay = Readable.from([rawBody]);
      Object.assign(replay, { receivedEncodedLength: rawBody.length });
      return replay;
    },
  }, async (request, reply) => {
    const envelope = youCanWebhookSchema.safeParse(request.body);
    const deliveryId = request.headers["x-youcan-delivery-id"];
    const topic = request.headers["x-youcan-topic"];
    if (!envelope.success || typeof deliveryId !== "string" || deliveryId.length > 200
      || typeof topic !== "string" || topic !== envelope.data.event_name) {
      return reply.code(400).send({ error: "بيانات Webhook غير صالحة.", code: "INVALID_WEBHOOK_PAYLOAD" });
    }
    const storeId = readWebhookStoreId(envelope.data.data);
    if (!storeId) {
      return reply.code(200).send({ accepted: true, ignored: true });
    }
    const match = findStoreForYouCanId(storeId);
    if (!match?.store.youcanConnection) {
      return reply.code(200).send({ accepted: true, ignored: true });
    }
    const connection = match.store.youcanConnection;
    if (connection.processedDeliveryIds.includes(deliveryId)
      || connection.pendingEvents.some((event) => event.deliveryId === deliveryId)) {
      return reply.code(200).send({ accepted: true, duplicate: true });
    }
    if (envelope.data.event_name === "app.uninstalled") {
      match.store.youcanConnection = null;
      match.store.save();
      return reply.code(200).send({ accepted: true });
    }
    const orderId = readExternalOrderId(envelope.data.data);
    if (!orderId) {
      return reply.code(400).send({ error: "معرف طلب YouCan غير موجود.", code: "WEBHOOK_ORDER_ID_MISSING" });
    }
    if (connection.pendingEvents.length >= 500) {
      return reply.code(503).send({ error: "Webhook queue is full.", code: "WEBHOOK_QUEUE_FULL" });
    }
    connection.pendingEvents.push({
      deliveryId,
      event: envelope.data.event_name === "order.created" ? "order.created" : "order.updated",
      orderId,
      receivedAt: new Date().toISOString(),
      attempts: 0,
    });
    match.store.save();
    scheduleWebhookProcessing(match.accountKey);
    return reply.code(202).send({ accepted: true });
  });

  app.post("/orders", async (request, reply) => {
    const store = storeForRequest(request);
    const input = orderInputSchema.parse(request.body);
    const phone = normalizeMoroccanPhone(input.phone);
    const product = productForAccount(store, input.productId);
    if (!product) {
      throw new AppError("Product not found.", 404, "PRODUCT_NOT_FOUND");
    }
    if (!hasAvailableStock(product, input.quantity)) {
      throw new AppError("Product is out of stock for that quantity.", 409, "OUT_OF_STOCK");
    }

    store.productStocks.set(product.id, product.stock - input.quantity);

    const order: Order = {
      id: randomUUID(),
      customerName: input.customerName,
      phone,
      productId: product.id,
      productName: product.name,
      quantity: input.quantity,
      unitPriceMad: product.priceMad,
      totalMad: product.priceMad * input.quantity,
      address: input.address,
      status: "awaiting_confirmation",
      source: "manual",
    };
    store.orders.set(order.id, order);
    store.save();
    return reply.code(201).send({
      order,
      confirmationRequired: true,
      confirmationMessage: `Confirm order ${order.id}: ${order.quantity} x ${order.productName}, ${order.totalMad} MAD, cash on delivery. Reply YES to confirm.`,
    });
  });

  app.post<{ Params: { orderId: string } }>("/orders/:orderId/confirm", async (request) => {
    const store = storeForRequest(request);
    confirmationSchema.parse(request.body);
    const order = store.orders.get(request.params.orderId);
    if (!order) {
      throw new AppError("Order not found.", 404, "ORDER_NOT_FOUND");
    }
    if (order.status === "confirmed") {
      throw new AppError("Order has already been confirmed.", 409, "ORDER_ALREADY_CONFIRMED");
    }
    if (order.status !== "awaiting_confirmation") {
      throw new AppError("Order cannot be confirmed in its current status.", 409, "INVALID_ORDER_TRANSITION");
    }
    order.status = "confirmed";
    if (order.source === "youcan") {
      order.resolvedExternalFingerprint = undefined;
      order.statusConflict = order.suggestedStatus !== order.status || hasDeliveredExternalStatus(order);
    }
    store.save();
    return { order };
  });

  app.patch<{ Params: { orderId: string } }>("/orders/:orderId/status", async (request) => {
    const store = storeForRequest(request);
    const input = orderStatusSchema.parse(request.body);
    const order = store.orders.get(request.params.orderId);
    if (!order) {
      throw new AppError("Order not found.", 404, "ORDER_NOT_FOUND");
    }
    const allowedNextStatuses: Record<OrderStatus, OrderStatus[]> = {
      awaiting_confirmation: ["cancelled"],
      confirmed: ["processing", "cancelled"],
      processing: ["shipped", "cancelled"],
      shipped: ["delivered"],
      delivered: [],
      cancelled: [],
    };
    if (!allowedNextStatuses[order.status].includes(input.status)) {
      throw new AppError("Order status transition is not allowed.", 409, "INVALID_ORDER_TRANSITION");
    }
    if (input.status === "cancelled" && order.status !== "cancelled") {
      const product = productForAccount(store, order.productId);
      if (product) {
        store.productStocks.set(product.id, product.stock + order.quantity);
      }
    }
    order.status = input.status;
    if (order.source === "youcan") {
      order.resolvedExternalFingerprint = undefined;
      order.statusConflict = order.suggestedStatus !== order.status || hasDeliveredExternalStatus(order);
    }
    store.save();
    return { order };
  });

  app.patch<{ Params: { productId: string } }>("/products/:productId/stock", async (request) => {
    const store = storeForRequest(request);
    const input = productStockSchema.parse(request.body);
    const product = productForAccount(store, request.params.productId);
    if (!product) {
      throw new AppError("Product not found.", 404, "PRODUCT_NOT_FOUND");
    }
    store.productStocks.set(product.id, input.stock);
    store.save();
    return { product: { ...product, stock: input.stock } };
  });

  app.get("/conversations", async (request) => ({
    conversations: [...storeForRequest(request).conversations.values()],
  }));

  app.post("/conversations", async (request, reply) => {
    const store = storeForRequest(request);
    const input = conversationInputSchema.parse(request.body);
    const conversation: Conversation = {
      id: randomUUID(),
      phone: normalizeMoroccanPhone(input.phone),
      status: "ai",
      messages: [],
    };
    store.conversations.set(conversation.id, conversation);
    store.save();
    return reply.code(201).send({ conversation });
  });

  app.post<{ Params: { conversationId: string } }>("/conversations/:conversationId/messages", async (request) => {
    const store = storeForRequest(request);
    const input = messageInputSchema.parse(request.body);
    const conversation = store.conversations.get(request.params.conversationId);
    if (!conversation) {
      throw new AppError("Conversation not found.", 404, "CONVERSATION_NOT_FOUND");
    }
    const customerMessage = { role: "customer" as const, text: input.text, sentAt: new Date().toISOString() };
    conversation.messages.push(customerMessage);

    if (conversation.status === "human") {
      return { conversation, automatedReply: false, handoffReason: conversation.handoffReason };
    }

    const response = await dependencies.claude.reply(input.text, productsForAccount(store));
    await dependencies.whatsapp.sendMessage(conversation.phone, response);
    conversation.messages.push({
      role: "assistant",
      text: response,
      sentAt: new Date().toISOString(),
    });
    store.save();
    return { conversation, automatedReply: true };
  });

  app.post<{ Params: { conversationId: string } }>("/conversations/:conversationId/replies", async (request) => {
    const store = storeForRequest(request);
    const input = replyInputSchema.parse(request.body);
    const conversation = store.conversations.get(request.params.conversationId);
    if (!conversation) {
      throw new AppError("Conversation not found.", 404, "CONVERSATION_NOT_FOUND");
    }
    if (conversation.status !== "human") {
      throw new AppError("Transfer the conversation to an agent before replying.", 409, "HANDOFF_REQUIRED");
    }
    conversation.messages.push({ role: "agent", text: input.text, sentAt: new Date().toISOString() });
    store.save();
    return { conversation };
  });

  app.post<{ Params: { conversationId: string } }>("/conversations/:conversationId/handoff", async (request) => {
    const store = storeForRequest(request);
    const input = handoffInputSchema.parse(request.body);
    const conversation = store.conversations.get(request.params.conversationId);
    if (!conversation) {
      throw new AppError("Conversation not found.", 404, "CONVERSATION_NOT_FOUND");
    }
    conversation.status = "human";
    conversation.handoffReason = input.reason;
    store.save();
    return { conversation };
  });

  if (youCanClient) {
    for (const account of accountStore.listStores()) {
      const accountKey = account.username.toLocaleLowerCase();
      if (storeForAccount(accountKey).youcanConnection?.pendingEvents.length) {
        scheduleWebhookProcessing(accountKey);
      }
    }
  }

  return app;
}
