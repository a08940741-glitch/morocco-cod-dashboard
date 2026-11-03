import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { afterEach, describe, it } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { JsonFileStore, MemoryStore } from "../src/store.js";
import {
  decryptTokens,
  encryptTokens,
  mapYouCanOrder,
  YouCanApiError,
  YouCanClient,
  YouCanOrderMappingError,
} from "../src/youcan.js";
import { MockClaudeProvider, MockWhatsAppAdapter } from "../src/mocks.js";

const tokenEncryptionKey = "a".repeat(64);
const clientSecret = "test-youcan-client-secret";

function sampleOrder(createdAt = new Date().toISOString()) {
  return {
    id: "order-1",
    created_at: createdAt,
    updated_at: createdAt,
    total: 349,
    currency: "MAD",
    status_new: "processing",
    shipping_status: "shipped",
    customer: { full_name: "زبون تجريبي", phone: "0612345678" },
    shipping: {
      price: 25,
      address: {
        first_line: "شارع تجريبي 1",
        city: "الدار البيضاء",
        region: "الدار البيضاء سطات",
      },
    },
    discount: { value: 10, type: 1, reason: "عرض" },
    payment: { gateway_type_text: "الدفع عند الاستلام" },
    variants: [{
      id: "variant-line-1",
      price: 324,
      quantity: 1,
      variant: { values: ["أسود"], product: { id: "product-1", name: "منتج تجريبي" } },
    }],
  };
}

describe("YouCan integration", () => {
  const apps: ReturnType<typeof createApp>[] = [];
  const temporaryDirectories: string[] = [];

  afterEach(async () => {
    await Promise.all(apps.splice(0).map((app) => app.close()));
    for (const directory of temporaryDirectories.splice(0)) {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("encrypts tokens and maps order fields without advancing local status", () => {
    const tokens = { accessToken: "access-test", refreshToken: "refresh-test", expiresAt: Date.now() + 60_000 };
    const encrypted = encryptTokens(tokens, tokenEncryptionKey);
    assert.deepEqual(decryptTokens(encrypted, tokenEncryptionKey), tokens);
    assert.throws(() => decryptTokens({ ...encrypted, authTag: "invalid" }, tokenEncryptionKey));

    const order = mapYouCanOrder(sampleOrder());
    assert.equal(order.source, "youcan");
    assert.equal(order.externalId, "order-1");
    assert.equal(order.customerName, "زبون تجريبي");
    assert.equal(order.phone, "+212612345678");
    assert.equal(order.city, "الدار البيضاء");
    assert.equal(order.address, "شارع تجريبي 1، الدار البيضاء، الدار البيضاء سطات");
    assert.equal(order.shippingMad, 25);
    assert.equal(order.discount?.value, 10);
    assert.equal(order.paymentMethod, "الدفع عند الاستلام");
    assert.equal(order.items?.[0]?.quantity, 1);
    assert.equal(order.status, "awaiting_confirmation");
    assert.equal(order.suggestedStatus, "shipped");
    assert.equal(order.statusConflict, true);
    const deliveredExternally = mapYouCanOrder({ ...sampleOrder(), shipping_status: "delivered" });
    assert.equal(deliveredExternally.status, "awaiting_confirmation");
    assert.equal(deliveredExternally.statusConflict, true);
    assert.throws(
      () => mapYouCanOrder({ ...sampleOrder(), currency: "USD" }),
      (error: unknown) => error instanceof YouCanOrderMappingError && error.code === "UNSUPPORTED_ORDER_CURRENCY",
    );
    assert.throws(
      () => mapYouCanOrder({ ...sampleOrder(), customer: undefined }),
      (error: unknown) => error instanceof YouCanOrderMappingError && error.code === "MISSING_CUSTOMER_NAME",
    );
  });

  it("retries rate-limited reads and surfaces invalid OAuth credentials", async () => {
    let attempts = 0;
    const client = new YouCanClient({
      clientId: "test-client",
      clientSecret,
      publicAppUrl: "https://dashboard.example.test",
      tokenEncryptionKey,
    }, async () => {
      attempts += 1;
      if (attempts === 1) {
        return new Response(JSON.stringify({ status: 429 }), {
          status: 429,
          headers: { "retry-after": "0" },
        });
      }
      return Response.json({
        data: [],
        meta: { pagination: { current_page: 1, total_pages: 0 } },
      });
    });
    const page = await client.listOrders("access-test", 1);
    assert.equal(page.orders.length, 0);
    assert.equal(attempts, 2);

    const invalidCredentials = new YouCanClient({
      clientId: "test-client",
      clientSecret,
      publicAppUrl: "https://dashboard.example.test",
      tokenEncryptionKey,
    }, async () => Response.json({ error: "invalid_client" }, { status: 401 }));
    await assert.rejects(
      invalidCredentials.exchangeCode("invalid-code"),
      (error: unknown) => error instanceof YouCanApiError
        && error.code === "TOKEN_REQUEST_REJECTED"
        && error.statusCode === 401,
    );
  });

  it("requires complete HTTPS YouCan settings in production", () => {
    const base = {
      NODE_ENV: "production",
      SESSION_SECRET: "test-session-secret-at-least-32-characters",
      PUBLIC_APP_URL: "http://dashboard.example.test",
      YOUCAN_CLIENT_ID: "test-client",
      YOUCAN_CLIENT_SECRET: clientSecret,
      YOUCAN_TOKEN_ENCRYPTION_KEY: tokenEncryptionKey,
    };
    assert.throws(() => loadConfig(base));
    assert.throws(() => loadConfig({
      NODE_ENV: "test",
      SESSION_SECRET: "test-session-secret-at-least-32-characters",
      PUBLIC_APP_URL: "https://dashboard.example.test",
    }));
  });

  it("persists imported orders and encrypted YouCan connection state", () => {
    const directory = mkdtempSync(join(tmpdir(), "morocco-cod-youcan-storage-"));
    temporaryDirectories.push(directory);
    const filePath = join(directory, "account.json");
    const store = new JsonFileStore(filePath);
    const order = mapYouCanOrder(sampleOrder());
    store.orders.set(order.id, order);
    store.youcanConnection = {
      storeId: "store-1",
      storeSlug: "zayroma",
      storeName: "Zayroma",
      storeDomain: "zayroma.youcan.store",
      connectedAt: new Date().toISOString(),
      encryptedTokens: encryptTokens({
        accessToken: "access-test",
        refreshToken: "refresh-test",
        expiresAt: Date.now() + 60_000,
      }, tokenEncryptionKey),
      accessTokenExpiresAt: Date.now() + 60_000,
      webhookSubscriptions: [{ event: "order.created", id: "subscription-1" }],
      sync: {
        counts: { imported: 1, updated: 0, skipped: 0, failed: 0 },
        errors: [],
      },
      processedDeliveryIds: [],
      pendingEvents: [],
    };
    store.save();

    const restored = new JsonFileStore(filePath);
    assert.equal(restored.orders.get(order.id)?.externalId, "order-1");
    assert.equal(restored.orders.get(order.id)?.externalSnapshot?.customerName, "زبون تجريبي");
    assert.equal(restored.youcanConnection?.storeId, "store-1");
    assert.equal(restored.youcanConnection?.encryptedTokens.ciphertext.includes("access-test"), false);
  });

  it("connects with mocked OAuth, syncs idempotently, and verifies webhook deliveries", async () => {
    const directory = mkdtempSync(join(tmpdir(), "morocco-cod-youcan-"));
    temporaryDirectories.push(directory);
    const dataFile = join(directory, "store.json");
    const config = loadConfig({
      NODE_ENV: "test",
      LOG_LEVEL: "silent",
      LOCAL_DATA_FILE: dataFile,
      SESSION_SECRET: "test-session-secret-at-least-32-characters",
      PUBLIC_APP_URL: "https://dashboard.example.test",
      YOUCAN_CLIENT_ID: "test-client",
      YOUCAN_CLIENT_SECRET: clientSecret,
      YOUCAN_TOKEN_ENCRYPTION_KEY: tokenEncryptionKey,
    });
    const store = new MemoryStore();
    const remoteOrder = sampleOrder(new Date(Date.now() + 60_000).toISOString());
    const secondRemoteOrder = { ...sampleOrder(new Date(Date.now() + 90_000).toISOString()), id: "order-2" };
    const subscriptions: string[] = [];
    const mockedFetch: typeof fetch = async (input, init) => {
      const url = new URL(String(input));
      if (url.pathname === "/oauth/token") {
        return Response.json({
          access_token: "access-test",
          refresh_token: "refresh-test",
          expires_in: 3600,
          token_type: "Bearer",
        });
      }
      if (url.pathname === "/me") {
        return Response.json({
          id: "store-1",
          store_id: "store-1",
          slug: "zayroma",
          name: "Zayroma",
          domain: "zayroma.youcan.store",
        });
      }
      if (url.pathname === "/resthooks/subscribe") {
        const body = JSON.parse(String(init?.body)) as { event: string };
        subscriptions.push(body.event);
        return Response.json({ id: `subscription-${body.event}` });
      }
      if (url.pathname === "/orders") {
        const page = Number(url.searchParams.get("page"));
        return Response.json({
          data: page === 1 ? [remoteOrder] : [secondRemoteOrder],
          meta: { pagination: { current_page: page, total_pages: 2 } },
        });
      }
      if (url.pathname === "/orders/order-1") return Response.json(remoteOrder);
      if (url.pathname.startsWith("/resthooks/unsubscribe/")) return new Response(null, { status: 204 });
      throw new Error(`Unexpected mocked YouCan URL: ${url.pathname}`);
    };
    const app = createApp(config, {
      whatsapp: new MockWhatsAppAdapter(),
      claude: new MockClaudeProvider(),
      storeFactory: () => store,
      youcanFetch: mockedFetch,
    });
    apps.push(app);

    const registration = await app.inject({
      method: "POST",
      url: "/auth/registration",
      payload: {
        fullName: "Site Owner",
        email: "owner@example.test",
        phone: "0612345678",
        storeName: "Test Store",
        username: "test-owner",
        password: "test-password-123",
      },
    });
    assert.equal(registration.statusCode, 201);
    const cookie = (registration.headers["set-cookie"] as string).split(";")[0] ?? "";
    const unauthorized = await app.inject({ method: "GET", url: "/integrations/youcan/status" });
    assert.equal(unauthorized.statusCode, 401);

    const connect = await app.inject({
      method: "POST",
      url: "/integrations/youcan/connect",
      headers: { cookie },
    });
    assert.equal(connect.statusCode, 200);
    const authorizationUrl = new URL(connect.json().authorizationUrl as string);
    const state = authorizationUrl.searchParams.get("state");
    assert.ok(state);
    assert.deepEqual(authorizationUrl.searchParams.getAll("scope[]"), [
      "read-orders",
      "view-store-info",
      "edit-rest-hooks",
      "delete-rest-hooks",
    ]);

    const callback = await app.inject({
      method: "GET",
      url: `/integrations/youcan/callback?code=mock-code&state=${state}`,
    });
    assert.equal(callback.statusCode, 302);
    assert.equal(subscriptions.length, 4);

    const firstSync = await app.inject({
      method: "POST",
      url: "/integrations/youcan/sync",
      headers: { cookie },
    });
    assert.equal(firstSync.statusCode, 200);
    assert.equal(firstSync.json().sync.counts.imported, 2);
    const orders = await app.inject({ method: "GET", url: "/orders", headers: { cookie } });
    assert.equal(orders.json().orders.length, 2);
    assert.equal(orders.json().orders[0].status, "awaiting_confirmation");

    const secondSync = await app.inject({
      method: "POST",
      url: "/integrations/youcan/sync",
      headers: { cookie },
    });
    assert.equal(secondSync.statusCode, 200);
    assert.equal(secondSync.json().sync.counts.skipped, 2, JSON.stringify(secondSync.json()));
    assert.equal((await app.inject({ method: "GET", url: "/orders", headers: { cookie } })).json().orders.length, 2);

    remoteOrder.customer.full_name = "اسم جديد في YouCan";
    remoteOrder.total = 399;
    remoteOrder.updated_at = new Date(Date.now() + 120_000).toISOString();
    const changedSync = await app.inject({
      method: "POST",
      url: "/integrations/youcan/sync",
      headers: { cookie },
    });
    assert.equal(changedSync.json().sync.counts.updated, 1);
    const syncedOrders = (await app.inject({ method: "GET", url: "/orders", headers: { cookie } })).json().orders;
    const changedOrder = syncedOrders.find((order: { externalId: string }) => order.externalId === "order-1");
    assert.equal(changedOrder.customerName, "زبون تجريبي");
    assert.equal(changedOrder.totalMad, 349);
    assert.equal(changedOrder.externalSnapshot.customerName, "اسم جديد في YouCan");
    assert.equal(changedOrder.externalSnapshot.totalMad, 399);
    assert.equal(changedOrder.dataConflict, true);

    const resolved = await app.inject({
      method: "POST",
      url: `/orders/${changedOrder.id}/sync-conflict/resolve`,
      headers: { cookie },
      payload: { resolution: "keep_local" },
    });
    assert.equal(resolved.statusCode, 200);
    const afterResolution = await app.inject({
      method: "POST",
      url: "/integrations/youcan/sync",
      headers: { cookie },
    });
    const keptLocalOrder = (await app.inject({ method: "GET", url: "/orders", headers: { cookie } })).json().orders
      .find((order: { externalId: string }) => order.externalId === "order-1");
    assert.equal(afterResolution.json().sync.counts.skipped, 2);
    assert.equal(keptLocalOrder.dataConflict, false);
    assert.equal(keptLocalOrder.statusConflict, false);

    const webhookBody = JSON.stringify({
      event_name: "order.updated",
      data: { id: "order-1", store_id: "store-1" },
    });
    const signature = createHmac("sha256", clientSecret).update(webhookBody).digest("hex");
    const webhookHeaders = {
      "content-type": "application/json",
      "x-youcan-signature": signature,
      "x-youcan-delivery-id": "delivery-1",
      "x-youcan-topic": "order.updated",
    };
    const invalidWebhook = await app.inject({
      method: "POST",
      url: "/integrations/youcan/webhook",
      headers: { ...webhookHeaders, "x-youcan-signature": "0".repeat(64) },
      payload: webhookBody,
    });
    assert.equal(invalidWebhook.statusCode, 401);
    const acceptedWebhook = await app.inject({
      method: "POST",
      url: "/integrations/youcan/webhook",
      headers: webhookHeaders,
      payload: webhookBody,
    });
    assert.equal(acceptedWebhook.statusCode, 202);
    const duplicateWebhook = await app.inject({
      method: "POST",
      url: "/integrations/youcan/webhook",
      headers: webhookHeaders,
      payload: webhookBody,
    });
    assert.equal(duplicateWebhook.json().duplicate, true);
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const status = await app.inject({
        method: "GET",
        url: "/integrations/youcan/status",
        headers: { cookie },
      });
      if (status.json().pendingEvents === 0) break;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    assert.equal((await app.inject({ method: "GET", url: "/orders", headers: { cookie } })).json().orders.length, 2);
    const status = await app.inject({
      method: "GET",
      url: "/integrations/youcan/status",
      headers: { cookie },
    });
    assert.equal(status.json().pendingEvents, 0);

    const disconnected = await app.inject({
      method: "POST",
      url: "/integrations/youcan/disconnect",
      headers: { cookie },
    });
    assert.equal(disconnected.statusCode, 200);
    assert.equal((await app.inject({ method: "GET", url: "/orders", headers: { cookie } })).json().orders.length, 2);
  });
});
