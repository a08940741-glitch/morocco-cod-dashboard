import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, resolve } from "node:path";
import { z } from "zod";

export const orderStatuses = [
  "awaiting_confirmation",
  "confirmed",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
] as const;

export type OrderStatus = (typeof orderStatuses)[number];

export interface OrderItem {
  externalId?: string | undefined;
  productName: string;
  variantName?: string | undefined;
  quantity: number;
  unitPriceMad: number;
  totalMad: number;
}

export interface YouCanOrderStatus {
  order?: string | undefined;
  confirmation?: string | undefined;
  shipping?: string | undefined;
  payment?: string | undefined;
}

export interface YouCanOrderSnapshot {
  customerName: string;
  phone: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPriceMad: number;
  totalMad: number;
  address: string;
  city?: string | undefined;
  shippingMad?: number | undefined;
  discount?: { value: number; type: number; reason?: string | undefined } | undefined;
  paymentMethod?: string | undefined;
  items?: OrderItem[] | undefined;
}

export interface Order {
  id: string;
  customerName: string;
  phone: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPriceMad: number;
  totalMad: number;
  address: string;
  status: OrderStatus;
  source?: "manual" | "youcan" | undefined;
  externalId?: string | undefined;
  city?: string | undefined;
  shippingMad?: number | undefined;
  discount?: { value: number; type: number; reason?: string | undefined } | undefined;
  paymentMethod?: string | undefined;
  items?: OrderItem[] | undefined;
  externalStatus?: YouCanOrderStatus | undefined;
  suggestedStatus?: OrderStatus | undefined;
  externalCreatedAt?: string | undefined;
  externalUpdatedAt?: string | undefined;
  externalFingerprint?: string | undefined;
  externalDataFingerprint?: string | undefined;
  externalSnapshot?: YouCanOrderSnapshot | undefined;
  statusConflict?: boolean | undefined;
  dataConflict?: boolean | undefined;
  resolvedExternalFingerprint?: string | undefined;
}

export interface YouCanEncryptedTokens {
  iv: string;
  authTag: string;
  ciphertext: string;
}

export interface YouCanPendingEvent {
  deliveryId: string;
  event: "order.created" | "order.updated";
  orderId: string;
  receivedAt: string;
  attempts: number;
}

export interface YouCanSyncState {
  lastAttemptAt?: string | undefined;
  lastSuccessAt?: string | undefined;
  counts: { imported: number; updated: number; skipped: number; failed: number };
  errors: Array<{ at: string; code: string; message: string; externalId?: string | undefined }>;
}

export interface YouCanConnection {
  storeId: string;
  storeSlug: string;
  storeName: string;
  storeDomain: string;
  connectedAt: string;
  encryptedTokens: YouCanEncryptedTokens;
  accessTokenExpiresAt: number;
  webhookSubscriptions: Array<{ event: string; id: string }>;
  sync: YouCanSyncState;
  processedDeliveryIds: string[];
  pendingEvents: YouCanPendingEvent[];
}

export interface ConversationMessage {
  role: "customer" | "assistant" | "agent";
  text: string;
  sentAt: string;
}

export interface Conversation {
  id: string;
  phone: string;
  status: "ai" | "human";
  handoffReason?: string;
  messages: ConversationMessage[];
}

const messageSchema = z.object({
  role: z.enum(["customer", "assistant", "agent"]),
  text: z.string(),
  sentAt: z.string(),
});

const orderSchema = z.object({
  id: z.string(),
  customerName: z.string(),
  phone: z.string(),
  productId: z.string(),
  productName: z.string(),
  quantity: z.number(),
  unitPriceMad: z.number(),
  totalMad: z.number(),
  address: z.string(),
  status: z.enum(orderStatuses),
  source: z.enum(["manual", "youcan"]).optional(),
  externalId: z.string().optional(),
  city: z.string().optional(),
  shippingMad: z.number().optional(),
  discount: z.object({
    value: z.number(),
    type: z.number(),
    reason: z.string().optional(),
  }).optional(),
  paymentMethod: z.string().optional(),
  items: z.array(z.object({
    externalId: z.string().optional(),
    productName: z.string(),
    variantName: z.string().optional(),
    quantity: z.number(),
    unitPriceMad: z.number(),
    totalMad: z.number(),
  })).optional(),
  externalStatus: z.object({
    order: z.string().optional(),
    confirmation: z.string().optional(),
    shipping: z.string().optional(),
    payment: z.string().optional(),
  }).optional(),
  suggestedStatus: z.enum(orderStatuses).optional(),
  externalCreatedAt: z.string().optional(),
  externalUpdatedAt: z.string().optional(),
  externalFingerprint: z.string().optional(),
  externalDataFingerprint: z.string().optional(),
  externalSnapshot: z.object({
    customerName: z.string(),
    phone: z.string(),
    productId: z.string(),
    productName: z.string(),
    quantity: z.number(),
    unitPriceMad: z.number(),
    totalMad: z.number(),
    address: z.string(),
    city: z.string().optional(),
    shippingMad: z.number().optional(),
    discount: z.object({
      value: z.number(),
      type: z.number(),
      reason: z.string().optional(),
    }).optional(),
    paymentMethod: z.string().optional(),
    items: z.array(z.object({
      externalId: z.string().optional(),
      productName: z.string(),
      variantName: z.string().optional(),
      quantity: z.number(),
      unitPriceMad: z.number(),
      totalMad: z.number(),
    })).optional(),
  }).optional(),
  statusConflict: z.boolean().optional(),
  dataConflict: z.boolean().optional(),
  resolvedExternalFingerprint: z.string().optional(),
});

const youCanConnectionSchema = z.object({
  storeId: z.string(),
  storeSlug: z.string(),
  storeName: z.string(),
  storeDomain: z.string(),
  connectedAt: z.string(),
  encryptedTokens: z.object({
    iv: z.string(),
    authTag: z.string(),
    ciphertext: z.string(),
  }),
  accessTokenExpiresAt: z.number(),
  webhookSubscriptions: z.array(z.object({ event: z.string(), id: z.string() })),
  sync: z.object({
    lastAttemptAt: z.string().optional(),
    lastSuccessAt: z.string().optional(),
    counts: z.object({
      imported: z.number().int().min(0),
      updated: z.number().int().min(0),
      skipped: z.number().int().min(0),
      failed: z.number().int().min(0),
    }),
    errors: z.array(z.object({
      at: z.string(),
      code: z.string(),
      message: z.string(),
      externalId: z.string().optional(),
    })),
  }),
  processedDeliveryIds: z.array(z.string()),
  pendingEvents: z.array(z.object({
    deliveryId: z.string(),
    event: z.enum(["order.created", "order.updated"]),
    orderId: z.string(),
    receivedAt: z.string(),
    attempts: z.number().int().min(0),
  })),
});

const conversationSchema = z.object({
  id: z.string(),
  phone: z.string(),
  status: z.enum(["ai", "human"]),
  handoffReason: z.string().optional(),
  messages: z.array(messageSchema),
});

const legacyPersistedStateSchema = z.object({
  version: z.literal(1),
  orders: z.array(orderSchema),
  conversations: z.array(conversationSchema),
});
const persistedStateSchema = z.discriminatedUnion("version", [
  legacyPersistedStateSchema,
  legacyPersistedStateSchema.extend({
    version: z.literal(2),
    productStocks: z.array(z.object({
      productId: z.string(),
      stock: z.number().int().min(0).max(5000),
    })),
  }),
  legacyPersistedStateSchema.extend({
    version: z.literal(3),
    productStocks: z.array(z.object({
      productId: z.string(),
      stock: z.number().int().min(0).max(5000),
    })),
    youcanConnection: youCanConnectionSchema.nullable().optional(),
  }),
]);

export interface LocalStore {
  readonly orders: Map<string, Order>;
  readonly conversations: Map<string, Conversation>;
  readonly productStocks: Map<string, number>;
  youcanConnection: YouCanConnection | null;
  save(): void;
}

export class MemoryStore implements LocalStore {
  readonly orders = new Map<string, Order>();
  readonly conversations = new Map<string, Conversation>();
  readonly productStocks = new Map<string, number>();
  youcanConnection: YouCanConnection | null = null;

  save(): void {}
}

export class JsonFileStore implements LocalStore {
  readonly orders = new Map<string, Order>();
  readonly conversations = new Map<string, Conversation>();
  readonly productStocks = new Map<string, number>();
  youcanConnection: YouCanConnection | null = null;
  private readonly filePath: string;

  constructor(filePath: string, legacyFilePath?: string) {
    this.filePath = resolve(filePath);
    try {
      let sourcePath = this.filePath;
      let contents: string;
      try {
        contents = readFileSync(sourcePath, "utf8");
      } catch (error) {
        if (!isMissingFile(error) || !legacyFilePath) throw error;
        sourcePath = resolve(legacyFilePath);
        contents = readFileSync(sourcePath, "utf8");
      }
      const parsed: unknown = JSON.parse(contents);
      const state = persistedStateSchema.parse(parsed);
      for (const order of state.orders) this.orders.set(order.id, order);
      for (const conversation of state.conversations) {
        const value: Conversation = {
          id: conversation.id,
          phone: conversation.phone,
          status: conversation.status,
          messages: conversation.messages,
          ...(conversation.handoffReason === undefined ? {} : { handoffReason: conversation.handoffReason }),
        };
        this.conversations.set(value.id, value);
      }
      if (state.version === 2 || state.version === 3) {
        for (const productStock of state.productStocks) {
          this.productStocks.set(productStock.productId, productStock.stock);
        }
      }
      if (state.version === 3) this.youcanConnection = state.youcanConnection ?? null;
    } catch (error) {
      if (isMissingFile(error)) return;
      throw new Error(`Unable to load local data file "${this.filePath}".`, { cause: error });
    }
  }

  save(): void {
    const state = {
      version: 3 as const,
      orders: [...this.orders.values()],
      conversations: [...this.conversations.values()],
      productStocks: [...this.productStocks].map(([productId, stock]) => ({ productId, stock })),
      youcanConnection: this.youcanConnection,
    };
    const directory = dirname(this.filePath);
    const temporaryPath = `${this.filePath}.${process.pid}.tmp`;
    mkdirSync(directory, { recursive: true });
    writeFileSync(temporaryPath, `${JSON.stringify(state, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
    renameSync(temporaryPath, this.filePath);
  }
}

function isMissingFile(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT";
}

export function createLocalStore(nodeEnv: string, filePath: string): LocalStore {
  return nodeEnv === "test" ? new MemoryStore() : new JsonFileStore(filePath);
}

export function createAccountStore(
  nodeEnv: string,
  filePath: string,
  username: string,
  legacyOwnerUsername?: string,
): LocalStore {
  if (nodeEnv === "test") return new MemoryStore();
  const accountId = createHash("sha256").update(username.toLocaleLowerCase()).digest("hex");
  const tenantFilePath = `${resolve(filePath)}.accounts/${accountId}.json`;
  const ownsLegacyData = legacyOwnerUsername !== undefined
    && username.toLocaleLowerCase() === legacyOwnerUsername.toLocaleLowerCase();
  return new JsonFileStore(tenantFilePath, ownsLegacyData ? filePath : undefined);
}
