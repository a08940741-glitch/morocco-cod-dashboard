import assert from "node:assert/strict";
import { randomUUID, scryptSync } from "node:crypto";
import { afterEach, describe, it } from "node:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Script } from "node:vm";
import type { FastifyInstance } from "fastify";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { dashboardHtml } from "../src/dashboard.js";
import { findProduct } from "../src/catalog.js";
import { MockClaudeProvider, MockWhatsAppAdapter } from "../src/mocks.js";
import { JsonFileStore } from "../src/store.js";

const testDataFile = join(tmpdir(), `darija-desk-test-${randomUUID()}.json`);
const accountFile = `${testDataFile}.admin-account.json`;
const testUsername = "test-admin";
const testPassword = "test-password-123";
function registrationPayload(username: string, email = `${username}@example.com`, phone = "0612345678") {
  return {
    fullName: "Test Administrator",
    email,
    phone,
    storeName: "Test Store",
    username,
    password: testPassword,
  };
}
const config = loadConfig({
  NODE_ENV: "test",
  LOG_LEVEL: "silent",
  LOCAL_DATA_FILE: testDataFile,
  SESSION_SECRET: "test-session-secret-at-least-32-characters",
});

describe("local support prototype", () => {
  const apps: ReturnType<typeof createApp>[] = [];
  const temporaryDirectories: string[] = [];
  const cookies = new WeakMap<FastifyInstance, string>();
  const ownerCookies = new WeakMap<FastifyInstance, string>();

  afterEach(async () => {
    await Promise.all(apps.splice(0).map((app) => app.close()));
    for (const directory of temporaryDirectories.splice(0)) {
      rmSync(directory, { recursive: true, force: true });
    }
    rmSync(accountFile, { force: true });
  });

  async function authenticate(app: FastifyInstance) {
    const setup = await app.inject({ method: "GET", url: "/auth/setup" });
    const registering = setup.json().setupRequired;
    const login = registering
      ? (await registerAccount(app, registrationPayload(testUsername))).verified
      : await app.inject({
        method: "POST",
        url: "/auth/login",
        payload: { username: testUsername, password: testPassword },
      });
    assert.ok(login);
    assert.equal(login.statusCode, registering ? 201 : 200);
    const setCookie = login.headers["set-cookie"];
    assert.equal(typeof setCookie, "string");
    cookies.set(app, setCookie.split(";")[0] ?? "");
  }

  async function makeApp() {
    const app = createTestApp();
    await authenticate(app);
    return app;
  }

  function createTestApp(
    appConfig = config,
  ) {
    const app = createApp(appConfig, {
      whatsapp: new MockWhatsAppAdapter(),
      claude: new MockClaudeProvider(),
    });
    apps.push(app);
    return app;
  }

  async function registerAccount(app: FastifyInstance, payload: ReturnType<typeof registrationPayload>) {
    const started = await app.inject({
      method: "POST",
      url: "/auth/registration",
      payload,
    });
    if (started.statusCode === 201) {
      ownerCookies.set(app, (started.headers["set-cookie"] as string).split(";")[0] ?? "");
      return { started, verified: started };
    }
    if (started.statusCode !== 202) return { started, verified: undefined };

    const ownerCookie = ownerCookies.get(app);
    if (!ownerCookie) return { started, verified: undefined };
    const approved = await app.inject({
      method: "POST",
      url: "/auth/registrations/approve",
      headers: { cookie: ownerCookie },
      payload: { username: payload.username },
    });
    assert.equal(approved.statusCode, 200);
    const verified = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { username: payload.username, password: payload.password },
    });
    return { started, verified };
  }

  async function authenticateOwner(app: FastifyInstance, username: string) {
    const response = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { username, password: testPassword },
    });
    assert.equal(response.statusCode, 200);
    ownerCookies.set(app, (response.headers["set-cookie"] as string).split(";")[0] ?? "");
  }

  function request(app: FastifyInstance, options: Parameters<FastifyInstance["inject"]>[0]) {
    return app.inject({
      ...options,
      headers: { ...options.headers, cookie: cookies.get(app) },
    });
  }

  it("serves installable PWA assets without login", async () => {
    const app = createTestApp();
    const page = await app.inject({ method: "GET", url: "/" });
    assert.match(page.body, /<link rel="manifest" href="\/manifest.webmanifest">/);
    assert.match(page.body, /serviceWorker\.register\("\/sw\.js"\)/);

    const manifest = await app.inject({ method: "GET", url: "/manifest.webmanifest" });
    assert.equal(manifest.statusCode, 200);
    assert.match(String(manifest.headers["content-type"]), /application\/manifest\+json/);
    const data = manifest.json();
    assert.equal(data.dir, "rtl");
    assert.equal(data.display, "standalone");
    for (const icon of data.icons) {
      const response = await app.inject({ method: "GET", url: icon.src });
      assert.equal(response.statusCode, 200, icon.src);
      assert.equal(response.headers["content-type"], "image/png");
    }

    const worker = await app.inject({ method: "GET", url: "/sw.js" });
    assert.equal(worker.statusCode, 200);
    assert.match(String(worker.headers["content-type"]), /javascript/);
    assert.doesNotMatch(worker.body, /"\/orders"/);

    assert.notEqual((await app.inject({ method: "GET", url: "/icons/../app.ts" })).statusCode, 200);
    assert.equal((await app.inject({ method: "GET", url: "/icons/missing.png" })).statusCode, 404);
  });

  it("allows registering multiple accounts, rejects duplicate usernames, and revokes logout sessions", async () => {
    const app = createTestApp();
    assert.equal((await app.inject({ method: "GET", url: "/auth/setup" })).json().setupRequired, true);
    const unauthorized = await app.inject({ method: "GET", url: "/orders" });
    assert.equal(unauthorized.statusCode, 401);

    const invalidLogin = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { username: testUsername, password: "wrong-password-123" },
    });
    assert.equal(invalidLogin.statusCode, 409);
    assert.equal(invalidLogin.json().code, "ACCOUNT_SETUP_REQUIRED");

    const firstRegistration = await registerAccount(app, registrationPayload(testUsername));
    assert.equal(firstRegistration.started.statusCode, 201);
    const registered = firstRegistration.verified;
    assert.ok(registered);
    assert.equal(registered.statusCode, 201);
    assert.equal((await app.inject({ method: "GET", url: "/auth/setup" })).json().setupRequired, false);
    const second = await registerAccount(app, registrationPayload("second-admin", "second@example.com", "0622345678"));
    assert.equal(second.started.statusCode, 202);
    assert.equal(second.verified?.statusCode, 200);
    const duplicateAccount = await registerAccount(app, registrationPayload(testUsername.toUpperCase(), "other@example.com", "0632345678"));
    assert.equal(duplicateAccount.started.statusCode, 409);
    assert.equal(duplicateAccount.started.json().code, "ACCOUNT_ALREADY_EXISTS");
    const duplicateEmail = await registerAccount(app, registrationPayload("third-admin", "TEST-ADMIN@example.com", "0642345678"));
    assert.equal(duplicateEmail.started.statusCode, 409);
    cookies.set(app, (registered.headers["set-cookie"] as string).split(";")[0] ?? "");
    const authorized = await request(app, { method: "GET", url: "/orders" });
    assert.equal(authorized.statusCode, 200);

    await request(app, { method: "POST", url: "/auth/logout" });
    cookies.delete(app);
    const revoked = await app.inject({ method: "GET", url: "/orders" });
    assert.equal(revoked.statusCode, 401);

    const restartedApp = createTestApp();
    const anotherLogin = await restartedApp.inject({
      method: "POST",
      url: "/auth/login",
      payload: { username: "second-admin", password: testPassword },
    });
    assert.equal(anotherLogin.statusCode, 200);
    const secondSession = await restartedApp.inject({
      method: "GET",
      url: "/auth/session",
      headers: { cookie: (anotherLogin.headers["set-cookie"] as string).split(";")[0] ?? "" },
    });
    assert.equal(secondSession.json().role, "admin");
  });

  it("limits repeated failed login attempts", async () => {
    const app = createTestApp();
    assert.equal((await registerAccount(app, registrationPayload(testUsername))).verified?.statusCode, 201);
    for (let attempt = 0; attempt < 5; attempt++) {
      const response = await app.inject({
        method: "POST",
        url: "/auth/login",
        payload: { username: "wrong", password: "wrong-password-123" },
      });
      assert.equal(response.statusCode, 401);
    }
    const limited = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { username: testUsername, password: testPassword },
    });
    assert.equal(limited.statusCode, 429);
    assert.equal(limited.json().code, "LOGIN_RATE_LIMITED");
  });

  it("validates signup email and Moroccan phone before creating the account", async () => {
    const app = createTestApp();
    const invalidEmail = await app.inject({
      method: "POST",
      url: "/auth/registration",
      payload: { ...registrationPayload(testUsername), email: "not-an-email" },
    });
    assert.equal(invalidEmail.statusCode, 400);
    assert.equal(invalidEmail.json().code, "VALIDATION_ERROR");

    const invalidPhone = await app.inject({
      method: "POST",
      url: "/auth/registration",
      payload: { ...registrationPayload(testUsername), phone: "+33123456789" },
    });
    assert.equal(invalidPhone.statusCode, 400);
    assert.equal(invalidPhone.json().code, "INVALID_PHONE");
    assert.equal((await app.inject({ method: "GET", url: "/auth/setup" })).json().setupRequired, true);
  });

  it("lets the first account become owner and holds later registrations until owner approval", async () => {
    const app = createTestApp();
    const first = await app.inject({
      method: "POST",
      url: "/auth/registration",
      payload: registrationPayload(testUsername),
    });
    assert.equal(first.statusCode, 201);
    let ownerCookie = (first.headers["set-cookie"] as string).split(";")[0] ?? "";

    const pending = await app.inject({
      method: "POST",
      url: "/auth/registration",
      payload: registrationPayload("pending-admin", "pending@example.com", "0622345678"),
    });
    assert.equal(pending.statusCode, 202);
    assert.equal(pending.json().pendingApproval, true);
    assert.equal((await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { username: "pending-admin", password: testPassword },
    })).json().code, "ACCOUNT_PENDING_APPROVAL");
    const restartedApp = createTestApp();
    const ownerLogin = await restartedApp.inject({
      method: "POST",
      url: "/auth/login",
      payload: { username: testUsername, password: testPassword },
    });
    assert.equal(ownerLogin.statusCode, 200);
    ownerCookie = (ownerLogin.headers["set-cookie"] as string).split(";")[0] ?? "";
    assert.equal((await restartedApp.inject({
      method: "GET",
      url: "/auth/registrations/pending",
      headers: { cookie: ownerCookie },
    })).json().registrations[0].username, "pending-admin");
    const ownerStores = await restartedApp.inject({
      method: "GET",
      url: "/auth/stores",
      headers: { cookie: ownerCookie },
    });
    assert.equal(ownerStores.json().stores.length, 1);
    const pendingStoreAccess = await restartedApp.inject({
      method: "GET",
      url: "/orders",
      headers: { cookie: ownerCookie, "x-store-account": "pending-admin" },
    });
    assert.equal(pendingStoreAccess.statusCode, 404);

    const approved = await restartedApp.inject({
      method: "POST",
      url: "/auth/registrations/approve",
      headers: { cookie: ownerCookie },
      payload: { username: "pending-admin" },
    });
    assert.equal(approved.statusCode, 200);
    const secondPending = await restartedApp.inject({
      method: "POST",
      url: "/auth/registration",
      payload: registrationPayload("second-pending", "second-pending@example.com", "0632345678"),
    });
    assert.equal(secondPending.statusCode, 202);
    const login = await restartedApp.inject({
      method: "POST",
      url: "/auth/login",
      payload: { username: "pending-admin", password: testPassword },
    });
    assert.equal(login.statusCode, 200);
    const adminCookie = (login.headers["set-cookie"] as string).split(";")[0] ?? "";
    const adminForbidden = await restartedApp.inject({
      method: "POST",
      url: "/auth/registrations/approve",
      headers: { cookie: adminCookie },
      payload: { username: "second-pending" },
    });
    assert.equal(adminForbidden.statusCode, 403);
    const rejected = await restartedApp.inject({
      method: "POST",
      url: "/auth/registrations/reject",
      headers: { cookie: ownerCookie },
      payload: { username: "second-pending" },
    });
    assert.equal(rejected.statusCode, 200);
    const resubmitted = await restartedApp.inject({
      method: "POST",
      url: "/auth/registration",
      payload: registrationPayload("second-pending", "resubmitted@example.com", "0632345678"),
    });
    assert.equal(resubmitted.statusCode, 202);
    assert.equal((await restartedApp.inject({
      method: "GET",
      url: "/auth/registrations/pending",
      headers: { cookie: ownerCookie },
    })).json().registrations.length, 1);
  });

  it("isolates orders, conversations, and inventory between registered accounts", async () => {
    const app = createTestApp();
    const first = await registerAccount(app, registrationPayload(testUsername));
    assert.equal(first.verified?.statusCode, 201);
    const firstCookie = (first.verified?.headers["set-cookie"] as string).split(";")[0] ?? "";
    const ownerSession = await app.inject({ method: "GET", url: "/auth/session", headers: { cookie: firstCookie } });
    assert.equal(ownerSession.json().role, "owner");

    const firstOrder = await app.inject({
      method: "POST",
      url: "/orders",
      headers: { cookie: firstCookie },
      payload: {
        customerName: "Synthetic Customer One",
        phone: "0612345678",
        productId: "argan-oil-100",
        quantity: 1,
        address: "Synthetic Test Address, Rabat",
      },
    });
    assert.equal(firstOrder.statusCode, 201);
    const firstConversation = await app.inject({
      method: "POST",
      url: "/conversations",
      headers: { cookie: firstCookie },
      payload: { phone: "0612345678" },
    });
    assert.equal(firstConversation.statusCode, 201);
    const stockUpdate = await app.inject({
      method: "PATCH",
      url: "/products/argan-oil-100/stock",
      headers: { cookie: firstCookie },
      payload: { stock: 2 },
    });
    assert.equal(stockUpdate.statusCode, 200);

    const second = await registerAccount(app, registrationPayload("second-admin", "second@example.com", "0622345678"));
    assert.equal(second.verified?.statusCode, 200);
    const secondCookie = (second.verified?.headers["set-cookie"] as string).split(";")[0] ?? "";
    const stores = await app.inject({ method: "GET", url: "/auth/stores", headers: { cookie: firstCookie } });
    assert.equal(stores.json().stores.length, 2);
    assert.equal(stores.json().stores[0].username, testUsername);
    const nonOwnerStores = await app.inject({ method: "GET", url: "/auth/stores", headers: { cookie: secondCookie } });
    assert.equal(nonOwnerStores.statusCode, 403);
    const secondOrders = await app.inject({ method: "GET", url: "/orders", headers: { cookie: secondCookie } });
    const secondConversations = await app.inject({ method: "GET", url: "/conversations", headers: { cookie: secondCookie } });
    const secondProducts = await app.inject({ method: "GET", url: "/products", headers: { cookie: secondCookie } });
    assert.equal(secondOrders.json().orders.length, 0);
    assert.equal(secondConversations.json().conversations.length, 0);
    assert.equal(secondProducts.json().products.find((product: { id: string }) => product.id === "argan-oil-100").stock, 18);
    const deniedStoreSwitch = await app.inject({
      method: "GET",
      url: "/orders",
      headers: { cookie: secondCookie, "x-store-account": testUsername },
    });
    assert.equal(deniedStoreSwitch.statusCode, 403);

    const inaccessibleOrder = await app.inject({
      method: "POST",
      url: `/orders/${firstOrder.json().order.id}/confirm`,
      headers: { cookie: secondCookie },
      payload: { confirmed: true },
    });
    assert.equal(inaccessibleOrder.statusCode, 404);
    const inaccessibleConversation = await app.inject({
      method: "POST",
      url: `/conversations/${firstConversation.json().conversation.id}/handoff`,
      headers: { cookie: secondCookie },
      payload: { reason: "Synthetic test" },
    });
    assert.equal(inaccessibleConversation.statusCode, 404);

    const secondOrder = await app.inject({
      method: "POST",
      url: "/orders",
      headers: { cookie: secondCookie },
      payload: {
        customerName: "Synthetic Customer Two",
        phone: "0622345678",
        productId: "woven-basket",
        quantity: 1,
        address: "Synthetic Test Address, Fes",
      },
    });
    assert.equal(secondOrder.statusCode, 201);
    const ownerSelectedStore = await app.inject({
      method: "GET",
      url: "/orders",
      headers: { cookie: firstCookie, "x-store-account": "second-admin" },
    });
    assert.equal(ownerSelectedStore.json().orders[0]?.id, secondOrder.json().order.id);
    const ownerManagedStore = await app.inject({
      method: "POST",
      url: `/orders/${secondOrder.json().order.id}/confirm`,
      headers: { cookie: firstCookie, "x-store-account": "second-admin" },
      payload: { confirmed: true },
    });
    assert.equal(ownerManagedStore.statusCode, 200);

    const firstOrders = await app.inject({ method: "GET", url: "/orders", headers: { cookie: firstCookie } });
    const firstProducts = await app.inject({ method: "GET", url: "/products", headers: { cookie: firstCookie } });
    assert.equal(firstOrders.json().orders.length, 1);
    assert.equal(firstProducts.json().products.find((product: { id: string }) => product.id === "argan-oil-100").stock, 2);
  });

  it("lets an owner with an Arabic username select their store through the percent-encoded header", async () => {
    const app = createTestApp();
    const owner = await registerAccount(app, registrationPayload("وك مىز", "arabic-owner@example.com"));
    const ownerCookie = (owner.verified?.headers["set-cookie"] as string).split(";")[0] ?? "";
    const orders = await app.inject({
      method: "GET",
      url: "/orders",
      headers: { cookie: ownerCookie, "x-store-account": encodeURIComponent("وك مىز") },
    });
    assert.equal(orders.statusCode, 200);
    const malformed = await app.inject({
      method: "GET",
      url: "/orders",
      headers: { cookie: ownerCookie, "x-store-account": "%E0%A4%A" },
    });
    assert.equal(malformed.statusCode, 400);
  });

  it("assigns existing shared data to the first account without modifying the legacy file", async () => {
    const directory = mkdtempSync(join(tmpdir(), "darija-desk-tenant-migration-"));
    temporaryDirectories.push(directory);
    const legacyFile = join(directory, "legacy-store.json");
    const legacyState = {
      version: 1,
      orders: [{
        id: "legacy-order",
        customerName: "Synthetic Legacy Customer",
        phone: "+212612345678",
        productId: "argan-oil-100",
        productName: "Argan Oil 100 ml",
        quantity: 1,
        unitPriceMad: 129,
        totalMad: 129,
        address: "Synthetic Legacy Address, Rabat",
        status: "confirmed",
      }],
      conversations: [{
        id: "legacy-conversation",
        phone: "+212612345678",
        status: "ai",
        messages: [],
      }],
    };
    writeFileSync(legacyFile, `${JSON.stringify(legacyState)}\n`, "utf8");
    const originalLegacyFile = readFileSync(legacyFile, "utf8");
    const migrationConfig = loadConfig({
      NODE_ENV: "development",
      LOG_LEVEL: "silent",
      LOCAL_DATA_FILE: legacyFile,
      SESSION_SECRET: "test-session-secret-at-least-32-characters",
    });
    const app = createTestApp(migrationConfig);

    const first = await registerAccount(app, registrationPayload("migration-owner"));
    assert.equal(first.verified?.statusCode, 201);
    const firstCookie = (first.verified?.headers["set-cookie"] as string).split(";")[0] ?? "";
    const firstOrders = await app.inject({ method: "GET", url: "/orders", headers: { cookie: firstCookie } });
    const firstConversations = await app.inject({ method: "GET", url: "/conversations", headers: { cookie: firstCookie } });
    assert.equal(firstOrders.json().orders[0]?.id, "legacy-order");
    assert.equal(firstConversations.json().conversations[0]?.id, "legacy-conversation");

    const second = await registerAccount(app, registrationPayload("migration-other", "migration-other@example.com", "0622345678"));
    assert.equal(second.verified?.statusCode, 200);
    const secondCookie = (second.verified?.headers["set-cookie"] as string).split(";")[0] ?? "";
    const secondOrders = await app.inject({ method: "GET", url: "/orders", headers: { cookie: secondCookie } });
    const secondConversations = await app.inject({ method: "GET", url: "/conversations", headers: { cookie: secondCookie } });
    assert.equal(secondOrders.json().orders.length, 0);
    assert.equal(secondConversations.json().conversations.length, 0);
    assert.equal(readFileSync(legacyFile, "utf8"), originalLegacyFile);
  });

  it("preserves each account's orders and inventory across server restarts", async () => {
    const directory = mkdtempSync(join(tmpdir(), "darija-desk-tenant-restart-"));
    temporaryDirectories.push(directory);
    const restartConfig = loadConfig({
      NODE_ENV: "development",
      LOG_LEVEL: "silent",
      LOCAL_DATA_FILE: join(directory, "store.json"),
      SESSION_SECRET: "test-session-secret-at-least-32-characters",
    });
    const firstApp = createTestApp(restartConfig);
    const registered = await registerAccount(firstApp, registrationPayload("persistent-owner"));
    assert.equal(registered.verified?.statusCode, 201);
    const firstCookie = (registered.verified?.headers["set-cookie"] as string).split(";")[0] ?? "";
    const created = await firstApp.inject({
      method: "POST",
      url: "/orders",
      headers: { cookie: firstCookie },
      payload: {
        customerName: "Synthetic Persistent Customer",
        phone: "0612345678",
        productId: "argan-oil-100",
        quantity: 1,
        address: "Synthetic Persistent Address, Rabat",
      },
    });
    assert.equal(created.statusCode, 201);
    await firstApp.inject({
      method: "PATCH",
      url: "/products/argan-oil-100/stock",
      headers: { cookie: firstCookie },
      payload: { stock: 4 },
    });

    const restartedApp = createTestApp(restartConfig);
    const login = await restartedApp.inject({
      method: "POST",
      url: "/auth/login",
      payload: { username: "persistent-owner", password: testPassword },
    });
    assert.equal(login.statusCode, 200);
    const restartedCookie = (login.headers["set-cookie"] as string).split(";")[0] ?? "";
    ownerCookies.set(restartedApp, restartedCookie);
    const restoredOrders = await restartedApp.inject({
      method: "GET",
      url: "/orders",
      headers: { cookie: restartedCookie },
    });
    const restoredProducts = await restartedApp.inject({
      method: "GET",
      url: "/products",
      headers: { cookie: restartedCookie },
    });
    assert.equal(restoredOrders.json().orders[0]?.id, created.json().order.id);
    assert.equal(
      restoredProducts.json().products.find((product: { id: string }) => product.id === "argan-oil-100").stock,
      4,
    );

    const second = await registerAccount(
      restartedApp,
      registrationPayload("persistent-other", "persistent-other@example.com", "0622345678"),
    );
    assert.equal(second.verified?.statusCode, 200);
    const secondCookie = (second.verified?.headers["set-cookie"] as string).split(";")[0] ?? "";
    const secondOrders = await restartedApp.inject({
      method: "GET",
      url: "/orders",
      headers: { cookie: secondCookie },
    });
    assert.equal(secondOrders.json().orders.length, 0);
  });

  it("migrates the existing single-account file and preserves login access", async () => {
    const salt = "a".repeat(64);
    writeFileSync(accountFile, JSON.stringify({
      version: 1,
      username: testUsername,
      salt,
      passwordHash: scryptSync(testPassword, salt, 32).toString("hex"),
    }));
    const app = createTestApp();
    const login = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { username: testUsername, password: testPassword },
    });
    assert.equal(login.statusCode, 200);
    const session = await app.inject({
      method: "GET",
      url: "/auth/session",
      headers: { cookie: (login.headers["set-cookie"] as string).split(";")[0] ?? "" },
    });
    assert.equal(session.json().role, "owner");
  });

  it("assigns the owner role to the first account when migrating existing multi-account files", async () => {
    const salt = "b".repeat(64);
    const passwordHash = scryptSync(testPassword, salt, 32).toString("hex");
    writeFileSync(accountFile, JSON.stringify({
      version: 2,
      accounts: [
        { username: "first-admin", salt, passwordHash },
        { username: "second-admin", salt, passwordHash },
      ],
    }));
    const app = createTestApp();
    for (const [username, role] of [["first-admin", "owner"], ["second-admin", "admin"]]) {
      const login = await app.inject({
        method: "POST",
        url: "/auth/login",
        payload: { username, password: testPassword },
      });
      assert.equal(login.statusCode, 200);
      const session = await app.inject({
        method: "GET",
        url: "/auth/session",
        headers: { cookie: (login.headers["set-cookie"] as string).split(";")[0] ?? "" },
      });
      assert.equal(session.json().role, role);
    }
  });

  it("migrates existing version-3 accounts as approved", async () => {
    const salt = "c".repeat(64);
    const passwordHash = scryptSync(testPassword, salt, 32).toString("hex");
    writeFileSync(accountFile, JSON.stringify({
      version: 3,
      accounts: [{
        username: testUsername,
        fullName: "Existing Owner",
        email: "owner@example.com",
        phone: "+212612345678",
        storeName: "Existing Store",
        salt,
        passwordHash,
        role: "owner",
      }],
    }));
    const app = createTestApp();
    const login = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { username: testUsername, password: testPassword },
    });
    assert.equal(login.statusCode, 200);
    const saved = JSON.parse(readFileSync(accountFile, "utf8"));
    assert.equal(saved.version, 4);
    assert.equal(saved.accounts[0].status, "approved");
  });

  it("validates and normalizes Moroccan phone numbers", async () => {
    const app = await makeApp();
    const valid = await request(app, {
      method: "POST",
      url: "/conversations",
      payload: { phone: "06 12 34 56 78" },
    });

    assert.equal(valid.statusCode, 201);
    assert.equal(valid.json().conversation.phone, "+212612345678");

    const invalid = await request(app, {
      method: "POST",
      url: "/conversations",
      payload: { phone: "+33123456789" },
    });
    assert.equal(invalid.statusCode, 400);
    assert.equal(invalid.json().code, "INVALID_PHONE");
  });

  it("creates an unconfirmed COD order and confirms only explicit consent", async () => {
    const app = await makeApp();
    const created = await request(app, {
      method: "POST",
      url: "/orders",
      payload: {
        customerName: "Test Customer",
        phone: "0612345678",
        productId: "argan-oil-100",
        quantity: 2,
        address: "12 Example Street, Rabat",
      },
    });
    assert.equal(created.statusCode, 201);
    const { order } = created.json();
    assert.equal(order.totalMad, 258);
    assert.equal(order.status, "awaiting_confirmation");

    const missingConsent = await request(app, {
      method: "POST",
      url: `/orders/${order.id}/confirm`,
      payload: { confirmed: false },
    });
    assert.equal(missingConsent.statusCode, 400);

    const confirmed = await request(app, {
      method: "POST",
      url: `/orders/${order.id}/confirm`,
      payload: { confirmed: true },
    });
    assert.equal(confirmed.statusCode, 200);
    assert.equal(confirmed.json().order.status, "confirmed");

    const invalidConfirm = await request(app, {
      method: "POST",
      url: `/orders/${order.id}/confirm`,
      payload: { confirmed: true },
    });
    assert.equal(invalidConfirm.statusCode, 409);
    assert.equal(invalidConfirm.json().code, "ORDER_ALREADY_CONFIRMED");
  });

  it("blocks confirmation for orders outside the awaiting-confirmation state", async () => {
    const app = await makeApp();
    const created = await request(app, {
      method: "POST",
      url: "/orders",
      payload: {
        customerName: "Cancelled Customer",
        phone: "0612345678",
        productId: "ceramic-mug",
        quantity: 1,
        address: "15 Rue de l'Exemple, Marrakech",
      },
    });
    const orderId = created.json().order.id;
    await request(app, {
      method: "PATCH",
      url: `/orders/${orderId}/status`,
      payload: { status: "cancelled" },
    });

    const invalidConfirm = await request(app, {
      method: "POST",
      url: `/orders/${orderId}/confirm`,
      payload: { confirmed: true },
    });
    assert.equal(invalidConfirm.statusCode, 409);
    assert.equal(invalidConfirm.json().code, "INVALID_ORDER_TRANSITION");
  });

  it("returns MAD catalog prices, enforces stock, and releases stock when cancelled", async () => {
    const app = await makeApp();
    const catalog = await request(app, { method: "GET", url: "/products" });
    assert.ok(catalog.json().products.every((product: { priceMad: number }) => product.priceMad > 0));

    const product = findProduct("ceramic-mug");
    assert.ok(product);
    const previousStock = product.stock;
    const adjustedStock = await request(app, {
      method: "PATCH",
      url: "/products/ceramic-mug/stock",
      payload: { stock: 2 },
    });
    assert.equal(adjustedStock.statusCode, 200);

    const validOrder = await request(app, {
      method: "POST",
      url: "/orders",
      payload: {
        customerName: "Test Customer",
        phone: "0612345678",
        productId: "ceramic-mug",
        quantity: 2,
        address: "12 Example Street, Rabat",
      },
    });
    assert.equal(validOrder.statusCode, 201);
    assert.equal((await request(app, { method: "GET", url: "/products" })).json().products.find(
      (item: { id: string }) => item.id === "ceramic-mug",
    ).stock, 0);

    const outOfStock = await request(app, {
      method: "POST",
      url: "/orders",
      payload: {
        customerName: "Second Customer",
        phone: "0676543210",
        productId: "ceramic-mug",
        quantity: 1,
        address: "14 Example Street, Casablanca",
      },
    });
    assert.equal(outOfStock.statusCode, 409);
    assert.equal(outOfStock.json().code, "OUT_OF_STOCK");

    const cancelled = await request(app, {
      method: "PATCH",
      url: `/orders/${validOrder.json().order.id}/status`,
      payload: { status: "cancelled" },
    });
    assert.equal(cancelled.statusCode, 200);
    assert.equal((await request(app, { method: "GET", url: "/products" })).json().products.find(
      (item: { id: string }) => item.id === "ceramic-mug",
    ).stock, 2);
    await request(app, {
      method: "PATCH",
      url: "/products/ceramic-mug/stock",
      payload: { stock: previousStock },
    });

    const invalidOrder = await request(app, {
      method: "POST",
      url: "/orders",
      payload: {
        customerName: "Test Customer",
        phone: "0612345678",
        productId: "argan-oil-100",
        quantity: 0,
        address: "12 Example Street, Rabat",
      },
    });
    assert.equal(invalidOrder.statusCode, 400);
    assert.equal(invalidOrder.json().code, "VALIDATION_ERROR");
  });

  it("serves the local dashboard and supports guarded COD status changes", async () => {
    const app = await makeApp();
    const dashboard = await request(app, { method: "GET", url: "/" });
    assert.equal(dashboard.statusCode, 200);
    assert.match(dashboard.headers["content-type"] ?? "", /text\/html/);
    assert.equal(dashboard.headers["cache-control"], "no-store");
    assert.match(dashboard.body, /lang="ar" dir="rtl"/);
    assert.match(dashboard.body, /id="login-screen"/);
    assert.match(dashboard.body, /id="login-form"/);
    assert.match(dashboard.body, /الإحصائيات/);
    assert.match(dashboard.body, /الزبناء/);
    assert.match(dashboard.body, /المصاريف/);
    assert.match(dashboard.body, /صندوق وارد الدعم/);
    assert.match(dashboard.body, /AI نشط/);
    assert.match(dashboard.body, /تسليم لموظف/);

    const created = await request(app, {
      method: "POST",
      url: "/orders",
      payload: {
        customerName: "Test Customer",
        phone: "0612345678",
        productId: "ceramic-mug",
        quantity: 1,
        address: "Test address, Rabat",
      },
    });
    const orderId = created.json().order.id;
    const invalidTransition = await request(app, {
      method: "PATCH",
      url: `/orders/${orderId}/status`,
      payload: { status: "delivered" },
    });
    assert.equal(invalidTransition.statusCode, 409);
    assert.equal(invalidTransition.json().code, "INVALID_ORDER_TRANSITION");

    await request(app, { method: "POST", url: `/orders/${orderId}/confirm`, payload: { confirmed: true } });
    const processing = await request(app, {
      method: "PATCH",
      url: `/orders/${orderId}/status`,
      payload: { status: "processing" },
    });
    assert.equal(processing.statusCode, 200);
    assert.equal(processing.json().order.status, "processing");
    assert.equal((await request(app, { method: "GET", url: "/orders" })).json().orders.length, 1);
  });

  it("stops automated responses after human handoff", async () => {
    const whatsapp = new MockWhatsAppAdapter();
    const claude = new MockClaudeProvider();
    let app: FastifyInstance;
    app = createApp(config, { whatsapp, claude });
    apps.push(app);
    await authenticate(app);
    const created = await request(app, {
      method: "POST",
      url: "/conversations",
      payload: { phone: "+212 6 12 34 56 78" },
    });
    const conversationId = created.json().conversation.id;
    const firstMessage = await request(app, {
      method: "POST",
      url: `/conversations/${conversationId}/messages`,
      payload: { text: "Where is my order?" },
    });
    assert.equal(firstMessage.json().automatedReply, true);
    assert.equal(whatsapp.sentMessages.length, 1);
    assert.equal(whatsapp.sentMessages[0]?.to, "+212612345678");
    assert.match(whatsapp.sentMessages[0]?.text ?? "", /suivi|commande/i);
    assert.equal(firstMessage.json().conversation.messages.at(-1).role, "assistant");
    assert.equal(firstMessage.json().conversation.messages.at(-1).text, whatsapp.sentMessages[0]?.text);

    await request(app, {
      method: "POST",
      url: `/conversations/${conversationId}/handoff`,
      payload: { reason: "Customer requested an agent" },
    });
    const nextMessage = await request(app, {
      method: "POST",
      url: `/conversations/${conversationId}/messages`,
      payload: { text: "Please call me." },
    });
    assert.equal(nextMessage.json().automatedReply, false);
    assert.equal(whatsapp.sentMessages.length, 1);
    assert.equal(nextMessage.json().conversation.messages.at(-1).role, "customer");

    const reply = await request(app, {
      method: "POST",
      url: `/conversations/${conversationId}/replies`,
      payload: { text: "Bonjour, je vous aide." },
    });
    assert.equal(reply.statusCode, 200);
    assert.equal(reply.json().conversation.messages.at(-1).role, "agent");
    assert.equal((await request(app, { method: "GET", url: "/conversations" })).json().conversations.length, 1);
  });
});

describe("mock assistant", () => {
  it("answers Arabic price and stock questions using real catalog data", async () => {
    const assistant = new MockClaudeProvider();
    const priceReply = await assistant.reply("شحال ثمن زيت الأركان؟");
    const stockReply = await assistant.reply("شكون متوفر؟");
    assert.match(priceReply, /129|Argan Oil 100 ml|درهم/i);
    assert.match(stockReply, /المخزون|قطعة|Argan Oil 100 ml|Handmade Ceramic Mug|Woven Market Basket/i);
  });
});

describe("configuration", () => {
  it("rejects invalid ports", () => {
    assert.throws(() => loadConfig({ PORT: "70000" }));
  });

  it("requires a strong session secret", () => {
    assert.throws(() => loadConfig({ SESSION_SECRET: "too-short" }));
  });

});

describe("local dashboard", () => {
  it("provides buttons to switch between login and account registration", () => {
    assert.match(dashboardHtml, /id="show-register"/);
    assert.match(dashboardHtml, /id="show-login"/);
    assert.doesNotMatch(dashboardHtml, /registration-code|رمز التحقق|SNS|SMS/);
    assert.match(dashboardHtml, /id="store-switcher"/);
    assert.match(dashboardHtml, /id="owner-registrations"/);
    assert.match(dashboardHtml, /id="registration-help"/);
    assert.match(dashboardHtml, /طلبات الحسابات/);
    assert.doesNotMatch(dashboardHtml, /رمز الدعوة|inviteCode/);
  });

  it("includes a syntactically valid client script", () => {
    const script = dashboardHtml.match(/<script>([\s\S]*?)<\/script>/)?.[1];
    assert.ok(script);
    assert.doesNotThrow(() => new Script(script));
    assert.match(script, /\/auth\/registration/);
    assert.match(script, /\/auth\/registrations\//);
    assert.match(script, /"approve"/);
    assert.match(script, /options&&options\.body!==undefined&&!headers\["content-type"\]/);
    assert.match(script, /api\("\/auth\/logout",\{method:"POST"\}\)/);
  });
});

describe("local JSON persistence", () => {
  it("loads and saves local-only state", () => {
    const directory = mkdtempSync(join(tmpdir(), "darija-desk-test-"));
    try {
      const path = join(directory, "store.json");
      const store = new JsonFileStore(path);
      store.orders.set("test-order", {
        id: "test-order",
        customerName: "Synthetic Customer",
        phone: "+212612345678",
        productId: "ceramic-mug",
        productName: "Handmade Ceramic Mug",
        quantity: 1,
        unitPriceMad: 89,
        totalMad: 89,
        address: "Synthetic address, Rabat",
        status: "confirmed",
      });
      store.save();
      const reopened = new JsonFileStore(path);
      assert.equal(reopened.orders.get("test-order")?.totalMad, 89);
      assert.equal(reopened.orders.get("test-order")?.status, "confirmed");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
