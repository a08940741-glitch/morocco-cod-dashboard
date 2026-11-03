import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  randomUUID,
} from "node:crypto";
import { z } from "zod";
import { AppError } from "./errors.js";
import { normalizeMoroccanPhone } from "./phone.js";
import type {
  Order,
  OrderStatus,
  YouCanEncryptedTokens,
  YouCanOrderSnapshot,
  YouCanOrderStatus,
} from "./store.js";

const apiBaseUrl = "https://api.youcan.shop";
const authorizeUrl = "https://seller-area.youcan.shop/admin/oauth/authorize";
const tokenUrl = `${apiBaseUrl}/oauth/token`;
const retryableStatuses = new Set([429, 500, 502, 503, 504]);

export interface YouCanSettings {
  clientId: string;
  clientSecret: string;
  publicAppUrl: string;
  tokenEncryptionKey: string;
}

export interface YouCanTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

export interface YouCanStoreDetails {
  id: string;
  slug: string;
  name: string;
  domain: string;
}

export interface YouCanOrdersPage {
  orders: unknown[];
  currentPage: number;
  totalPages: number;
}

export class YouCanApiError extends Error {
  constructor(
    readonly code: string,
    readonly statusCode?: number,
  ) {
    super(code);
    this.name = "YouCanApiError";
  }
}

export class YouCanOrderMappingError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "YouCanOrderMappingError";
  }
}

const tokenResponseSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1).optional(),
  expires_in: z.number().int().positive(),
  token_type: z.string().optional(),
});

const storeDetailsSchema = z.object({
  id: z.string().min(1),
  store_id: z.string().min(1).optional(),
  slug: z.string().min(1),
  name: z.string().optional(),
  domain: z.string().optional(),
});

const ordersPageSchema = z.object({
  data: z.array(z.unknown()),
  meta: z.object({
    pagination: z.object({
      current_page: z.number().int().positive(),
      total_pages: z.number().int().min(0),
    }),
  }),
});

const orderSchema = z.object({
  id: z.string().min(1),
  created_at: z.string().min(1),
  updated_at: z.string().optional(),
  total: z.number().finite().nonnegative(),
  currency: z.string().min(1),
  status_new: z.union([z.string(), z.number()]).optional(),
  status_object: z.object({ slug: z.string().optional() }).optional(),
  confirmation_status: z.union([z.string(), z.number()]).optional(),
  shipping_status: z.union([z.string(), z.number()]).optional(),
  payment_status_new: z.union([z.string(), z.number()]).optional(),
  customer: z.object({
    first_name: z.string().optional(),
    last_name: z.string().optional(),
    full_name: z.string().optional(),
    phone: z.string().optional(),
  }).passthrough().optional(),
  shipping: z.object({
    price: z.number().finite().optional(),
    status_text: z.string().optional(),
    status_object: z.object({ slug: z.string().optional() }).optional(),
    address: z.unknown().optional(),
  }).passthrough().optional(),
  payment: z.object({
    status_text: z.string().optional(),
    gateway_type_text: z.string().optional(),
    payload: z.unknown().optional(),
  }).passthrough().optional(),
  discount: z.object({
    value: z.number().finite(),
    type: z.number().int(),
    reason: z.string().optional(),
    type_text: z.string().optional(),
  }).nullable().optional(),
  variants: z.array(z.object({
    id: z.string().optional(),
    price: z.number().finite().nonnegative(),
    quantity: z.number().int().positive(),
    variant: z.object({
      variations: z.record(z.string(), z.unknown()).optional(),
      values: z.array(z.string()).optional(),
      product: z.object({
        id: z.string().optional(),
        name: z.string().min(1),
      }).optional(),
    }).passthrough().optional(),
  })).min(1),
});

type YouCanOrderPayload = z.infer<typeof orderSchema>;

export class YouCanClient {
  constructor(
    private readonly settings: YouCanSettings,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  authorizationUrl(state: string): string {
    const url = new URL(authorizeUrl);
    url.searchParams.set("client_id", this.settings.clientId);
    url.searchParams.set("redirect_uri", this.redirectUri());
    url.searchParams.set("response_type", "code");
    url.searchParams.set("state", state);
    for (const scope of [
      "read-orders",
      "view-store-info",
      "edit-rest-hooks",
      "delete-rest-hooks",
    ]) {
      url.searchParams.append("scope[]", scope);
    }
    return url.toString();
  }

  async exchangeCode(code: string): Promise<YouCanTokens> {
    const response = await this.tokenRequest({
      grant_type: "authorization_code",
      client_id: this.settings.clientId,
      client_secret: this.settings.clientSecret,
      redirect_uri: this.redirectUri(),
      code,
    });
    if (!response.refresh_token) throw new YouCanApiError("TOKEN_RESPONSE_MISSING_REFRESH_TOKEN");
    return {
      accessToken: response.access_token,
      refreshToken: response.refresh_token,
      expiresAt: Date.now() + response.expires_in * 1000,
    };
  }

  async refreshTokens(refreshToken: string): Promise<YouCanTokens> {
    const response = await this.tokenRequest({
      grant_type: "refresh_token",
      client_id: this.settings.clientId,
      client_secret: this.settings.clientSecret,
      refresh_token: refreshToken,
    });
    return {
      accessToken: response.access_token,
      refreshToken: response.refresh_token ?? refreshToken,
      expiresAt: Date.now() + response.expires_in * 1000,
    };
  }

  async getStore(accessToken: string): Promise<YouCanStoreDetails> {
    const parsed = storeDetailsSchema.safeParse(await this.apiRequest("/me", accessToken));
    if (!parsed.success) throw new YouCanApiError("STORE_RESPONSE_INVALID");
    const data = parsed.data;
    return {
      id: data.store_id ?? data.id,
      slug: data.slug,
      name: data.name?.trim() || data.slug,
      domain: data.domain?.trim() || `${data.slug}.youcan.store`,
    };
  }

  async listOrders(accessToken: string, page: number): Promise<YouCanOrdersPage> {
    const query = new URLSearchParams({
      include: "customer,variants,payment,shipping,discount",
      page: String(page),
      sort_field: "created_at",
      sort_order: "desc",
    });
    const parsed = ordersPageSchema.safeParse(await this.apiRequest(`/orders?${query.toString()}`, accessToken));
    if (!parsed.success) throw new YouCanApiError("ORDERS_RESPONSE_INVALID");
    const data = parsed.data;
    return {
      orders: data.data,
      currentPage: data.meta.pagination.current_page,
      totalPages: data.meta.pagination.total_pages,
    };
  }

  async getOrder(accessToken: string, orderId: string): Promise<unknown> {
    const query = new URLSearchParams({ include: "customer,variants,payment,shipping,discount" });
    return this.apiRequest(`/orders/${encodeURIComponent(orderId)}?${query.toString()}`, accessToken);
  }

  async subscribe(accessToken: string, targetUrl: string, event: string): Promise<string> {
    const parsed = z.object({ id: z.string().min(1) }).safeParse(await this.apiRequest(
      "/resthooks/subscribe",
      accessToken,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ target_url: targetUrl, event }),
      },
    ));
    if (!parsed.success) throw new YouCanApiError("WEBHOOK_SUBSCRIPTION_RESPONSE_INVALID");
    return parsed.data.id;
  }

  async unsubscribe(accessToken: string, subscriptionId: string): Promise<void> {
    await this.apiRequest(`/resthooks/unsubscribe/${encodeURIComponent(subscriptionId)}`, accessToken, {
      method: "POST",
    });
  }

  private async tokenRequest(body: Record<string, string>) {
    let response: Response;
    try {
      response = await this.fetcher(tokenUrl, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
        body: new URLSearchParams(body),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new YouCanApiError("TOKEN_REQUEST_FAILED");
    }
    if (!response.ok) throw new YouCanApiError("TOKEN_REQUEST_REJECTED", response.status);
    let json: unknown;
    try {
      json = await response.json();
    } catch {
      throw new YouCanApiError("TOKEN_RESPONSE_INVALID");
    }
    const parsed = tokenResponseSchema.safeParse(json);
    if (!parsed.success) throw new YouCanApiError("TOKEN_RESPONSE_INVALID");
    return parsed.data;
  }

  private async apiRequest(path: string, accessToken: string, init?: RequestInit): Promise<unknown> {
    const url = new URL(path, apiBaseUrl);
    const maxAttempts = !init?.method || init.method.toUpperCase() === "GET" ? 3 : 1;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      let response: Response;
      try {
        response = await this.fetcher(url, {
          ...init,
          headers: {
            accept: "application/json",
            authorization: `Bearer ${accessToken}`,
            ...init?.headers,
          },
          signal: AbortSignal.timeout(10_000),
        });
      } catch {
        if (attempt === maxAttempts - 1) throw new YouCanApiError("API_REQUEST_FAILED");
        await delay(500 * (2 ** attempt));
        continue;
      }
      if (retryableStatuses.has(response.status) && attempt < maxAttempts - 1) {
        await delay(retryDelay(response.headers.get("retry-after"), attempt));
        continue;
      }
      if (!response.ok) throw new YouCanApiError("API_REQUEST_REJECTED", response.status);
      if (response.status === 204) return undefined;
      try {
        return await response.json();
      } catch {
        throw new YouCanApiError("API_RESPONSE_INVALID", response.status);
      }
    }
    throw new YouCanApiError("API_REQUEST_FAILED");
  }

  private redirectUri(): string {
    return new URL("/integrations/youcan/callback", this.settings.publicAppUrl).toString();
  }
}

export function encryptTokens(tokens: YouCanTokens, keyHex: string): YouCanEncryptedTokens {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(keyHex, "hex"), iv);
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(tokens), "utf8"),
    cipher.final(),
  ]);
  return {
    iv: iv.toString("base64"),
    authTag: cipher.getAuthTag().toString("base64"),
    ciphertext: ciphertext.toString("base64"),
  };
}

export function decryptTokens(encrypted: YouCanEncryptedTokens, keyHex: string): YouCanTokens {
  try {
    const decipher = createDecipheriv(
      "aes-256-gcm",
      Buffer.from(keyHex, "hex"),
      Buffer.from(encrypted.iv, "base64"),
    );
    decipher.setAuthTag(Buffer.from(encrypted.authTag, "base64"));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(encrypted.ciphertext, "base64")),
      decipher.final(),
    ]).toString("utf8");
    return z.object({
      accessToken: z.string().min(1),
      refreshToken: z.string().min(1),
      expiresAt: z.number().int().positive(),
    }).parse(JSON.parse(plaintext));
  } catch {
    throw new YouCanApiError("TOKEN_DECRYPTION_FAILED");
  }
}

export function mapYouCanOrder(value: unknown): Order {
  const parsed = orderSchema.safeParse(value);
  if (!parsed.success) throw new YouCanOrderMappingError("INVALID_ORDER_PAYLOAD");
  const order = parsed.data;
  if (order.currency.toUpperCase() !== "MAD") {
    throw new YouCanOrderMappingError("UNSUPPORTED_ORDER_CURRENCY");
  }
  if (!Number.isFinite(Date.parse(order.created_at))) {
    throw new YouCanOrderMappingError("INVALID_ORDER_CREATED_AT");
  }

  const address = firstAddress(order.shipping?.address);
  const customer = order.customer;
  const customerName = firstText(
    readString(address, "full_name"),
    customer?.full_name,
    [readString(address, "first_name"), readString(address, "last_name")].filter(isText).join(" "),
    [customer?.first_name, customer?.last_name].filter(isText).join(" "),
  );
  const phoneValue = firstText(readString(address, "phone"), customer?.phone);
  if (!customerName) throw new YouCanOrderMappingError("MISSING_CUSTOMER_NAME");
  if (!phoneValue) throw new YouCanOrderMappingError("MISSING_CUSTOMER_PHONE");
  let phone: string;
  try {
    phone = normalizeMoroccanPhone(phoneValue);
  } catch {
    throw new YouCanOrderMappingError("INVALID_CUSTOMER_PHONE");
  }

  const addressParts = [
    readString(address, "first_line"),
    readString(address, "second_line"),
    readString(address, "city"),
    readString(address, "region"),
    readString(address, "zip_code"),
  ].filter(isText);
  if (addressParts.length === 0) throw new YouCanOrderMappingError("MISSING_CUSTOMER_ADDRESS");

  const items = order.variants.map((item) => {
    const product = item.variant?.product;
    if (!product?.name) throw new YouCanOrderMappingError("MISSING_PRODUCT_NAME");
    const variantName = variantLabel(item.variant);
    return {
      ...(item.id ? { externalId: item.id } : {}),
      productName: product.name,
      ...(variantName ? { variantName } : {}),
      quantity: item.quantity,
      unitPriceMad: item.price,
      totalMad: item.price * item.quantity,
    };
  });
  const quantity = items.reduce((total, item) => total + item.quantity, 0);
  const externalStatus = extractExternalStatus(order);
  const suggestedStatus = mapSuggestedStatus(externalStatus);
  const city = readString(address, "city");
  const addressText = addressParts.join("، ");
  const payment = paymentMethod(order.payment);
  const snapshot: YouCanOrderSnapshot = {
    customerName,
    phone,
    productId: `youcan:${order.variants[0]?.variant?.product?.id ?? order.id}`,
    productName: items.map((item) => item.variantName
      ? `${item.productName} (${item.variantName})`
      : item.productName).join("، "),
    quantity,
    unitPriceMad: items[0]?.unitPriceMad ?? 0,
    totalMad: order.total,
    address: addressText,
    ...(city ? { city } : {}),
    shippingMad: order.shipping?.price ?? 0,
    ...(order.discount ? {
      discount: {
        value: order.discount.value,
        type: order.discount.type,
        ...(order.discount.reason ? { reason: order.discount.reason } : {}),
      },
    } : {}),
    ...(payment ? { paymentMethod: payment } : {}),
    items,
  };
  const externalDataFingerprint = createHash("sha256").update(JSON.stringify(snapshot)).digest("hex");
  const externalFingerprint = createHash("sha256")
    .update(JSON.stringify({ snapshot, externalStatus }))
    .digest("hex");
  const isDeliveredExternally = [externalStatus.shipping, externalStatus.order]
    .some((value) => value?.toLowerCase() === "delivered");
  return {
    id: randomUUID(),
    ...snapshot,
    status: "awaiting_confirmation",
    source: "youcan",
    externalId: order.id,
    externalStatus,
    suggestedStatus,
    externalCreatedAt: order.created_at,
    externalUpdatedAt: order.updated_at ?? order.created_at,
    externalFingerprint,
    externalDataFingerprint,
    externalSnapshot: snapshot,
    statusConflict: suggestedStatus !== "awaiting_confirmation" || isDeliveredExternally,
  };
}

export function getYouCanOrderCreatedAt(value: unknown): string | undefined {
  const parsed = z.object({ created_at: z.string().optional() }).safeParse(value);
  return parsed.success ? parsed.data.created_at : undefined;
}

function extractExternalStatus(order: YouCanOrderPayload): YouCanOrderStatus {
  const general = firstText(order.status_object?.slug, asString(order.status_new));
  const confirmation = asString(order.confirmation_status);
  const shipping = firstText(
    order.shipping?.status_object?.slug,
    order.shipping?.status_text,
    asString(order.shipping_status),
  );
  const payment = firstText(order.payment?.status_text, asString(order.payment_status_new));
  return {
    ...(general ? { order: general } : {}),
    ...(confirmation ? { confirmation } : {}),
    ...(shipping ? { shipping } : {}),
    ...(payment ? { payment } : {}),
  };
}

function mapSuggestedStatus(status: YouCanOrderStatus): OrderStatus {
  const values = [status.shipping, status.order, status.confirmation]
    .filter(isText)
    .map((value) => value.toLowerCase().replace(/_/g, "-"));
  if (values.some((value) => ["canceled", "cancelled", "canceled-by-seller"].includes(value))) return "cancelled";
  if (values.some((value) => ["shipped", "fulfilled"].includes(value))) return "shipped";
  if (values.includes("processing") || values.includes("processed")) return "processing";
  if (values.includes("confirmed")) return "confirmed";
  return "awaiting_confirmation";
}

function paymentMethod(payment: YouCanOrderPayload["payment"]): string | undefined {
  const gateway = firstText(payment?.gateway_type_text, readString(payment?.payload, "gateway"));
  return gateway;
}

function firstAddress(value: unknown): Record<string, unknown> | undefined {
  if (Array.isArray(value)) return value.map(asRecord).find((entry) => entry !== undefined);
  return asRecord(value);
}

function variantLabel(variant: YouCanOrderPayload["variants"][number]["variant"]): string | undefined {
  if (!variant) return undefined;
  const values = variant.values?.filter((value) => value.toLowerCase() !== "default") ?? [];
  if (values.length > 0) return values.join(" / ");
  const variations = variant.variations
    ? Object.values(variant.variations).filter(isText).filter((value) => value.toLowerCase() !== "default")
    : [];
  return variations.length > 0 ? variations.join(" / ") : undefined;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

function readString(value: unknown, key: string): string | undefined {
  const record = asRecord(value);
  const field = record?.[key];
  return isText(field) ? field : undefined;
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function asString(value: string | number | undefined): string | undefined {
  return value === undefined ? undefined : String(value);
}

function firstText(...values: Array<string | undefined>): string | undefined {
  return values.find(isText)?.trim();
}

function retryDelay(retryAfter: string | null, attempt: number): number {
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, 10_000);
    const dateDelay = Date.parse(retryAfter) - Date.now();
    if (Number.isFinite(dateDelay) && dateDelay >= 0) return Math.min(dateDelay, 10_000);
  }
  return 500 * (2 ** attempt);
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
