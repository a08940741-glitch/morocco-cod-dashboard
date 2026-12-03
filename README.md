# Darija Desk — local Moroccan COD support MVP

A locally hosted **internal management dashboard** and API prototype for Moroccan e-commerce customer support, WhatsApp-style conversations, and cash-on-delivery (COD) order management. The Arabic RTL interface includes a right-hand navy navigation rail, order and delivery statistics, estimated profit and expenses, customers, products, activity, and a WhatsApp-style support inbox. This is not a public-facing shop or customer checkout. The support and WhatsApp flows are simulations and send no messages. An optional YouCan order integration contacts YouCan only after the server is configured and a merchant explicitly authorizes the connection.

## Requirements

- Node.js 20 or newer
- npm

## Run locally

From this directory, run:

```powershell
npm.cmd install
Copy-Item .env.example .env
# Edit .env and set a random SESSION_SECRET (32+ characters).
npm.cmd run dev
```

Open the local dashboard at **http://127.0.0.1:3000**. The server listens on `127.0.0.1` by default. Visit `/health` to check the local API. Keep the terminal running `npm run dev` open while using the dashboard; press `Ctrl+C` in that terminal to stop it.

## Install as an app (PWA)

The dashboard is an installable Progressive Web App: Arabic RTL manifest (`/manifest.webmanifest`), icons in `public/icons/` and a service worker (`/sw.js`).

- **Android / Windows / Mac (Chrome or Edge):** open the site and press **⬇ تثبيت التطبيق** in the top bar, or the install icon in the address bar.
- **iPhone / iPad (Safari):** press **⬇ تثبيت التطبيق** for the hint, or Share → «إضافة إلى الشاشة الرئيسية».

Installing needs HTTPS (the Render URL) or `localhost`/`127.0.0.1`. Opening the app without internet shows the cached page with a red offline banner. The service worker caches only the public shell (page, manifest, icons): orders, customers and other API data are never cached and always come live from the server. After changing the shell, bump `pwaVersion` in `src/pwa.ts` so installed apps drop the old cache. Icons are generated from `public/brand-logo.jfif` with `powershell -ExecutionPolicy Bypass -File scripts/make-icons.ps1`.

## Android app (APK)

`apps/android` is a Capacitor shell that opens the COD server inside a native Android app (own icon, splash screen, no browser bar). It keeps all data on the server, so the phone app and the website show the same orders.

1. One-time tools (free): JDK 21 (`winget install Microsoft.OpenJDK.21`) and the Android SDK command-line tools in `%LOCALAPPDATA%\Android\Sdk\cmdline-tools\latest`, then accept the SDK licenses with `sdkmanager --licenses`. Set `JAVA_HOME` and `ANDROID_HOME`.
2. Put the server address in `apps/android/app-url.json`. Use the Render `https://` address for real phones; the default `http://10.0.2.2:3000` only reaches the PC from the Android emulator.
3. Build: `cd apps/android`, `npm install`, `npm run apk`. The APK is written to `apps/android/release/MoroccoCOD.apk`. Copy it to the phone and open it (allow "install unknown apps").

Icons and splash screens come from `public/icons` via `apps/android/make-android-icons.ps1`. This is a debug-signed APK for direct install; publishing on Google Play needs a signed release build and a Play developer account (paid), so that step is not done here.

## Deploy to Render

The repository includes a Render Blueprint in `render.yaml`. Push the project to a GitHub repository, then in Render choose **New → Blueprint** and select that repository. The Blueprint builds the TypeScript app, starts the production server, checks `/health`, and mounts a 1 GB persistent disk at `/var/data` for account records and each account's data file. It generates `SESSION_SECRET`.

Registration does not use invitation codes or SMS verification. On a fresh deployment, create your own first account before sharing the public URL because the first account becomes the site owner. Every later account remains pending until the site owner approves it in the dashboard's **طلبات الحسابات** section. Pending accounts cannot sign in, and the owner can approve or reject each request. Use a paid Render instance for persistent disks. This file-backed store is designed for one running instance only: do not scale it horizontally. Sessions are kept in memory, so restarting or redeploying logs users out. Order, customer, and conversation records are stored unencrypted; use synthetic data until production privacy and backup requirements have been reviewed.

Configuration is validated at startup and loaded from the local `.env` file by the `dev` and `start` scripts. Supported variables are `NODE_ENV`, `HOST`, `PORT`, `LOG_LEVEL`, `LOCAL_DATA_FILE`, and `SESSION_SECRET`; see `.env.example`. Set a random session secret of at least 32 characters. The first account receives the site-owner role and can switch between and manage all approved stores; additional accounts can access only their own store after owner approval. `LOCAL_DATA_FILE` defaults to `data/local-store.json`, which is created locally and ignored by git. Each account's orders, conversations, and inventory are stored in a separate JSON file under a sibling `.accounts` directory. Existing shared data in the original JSON file is assigned to the first registered account (or the existing primary account) and the original file is retained unchanged. Registration collects full name, a valid email, a valid Moroccan phone number, store name, username, and password (at least 12 characters); no verification message is sent. Pending registrations and approved accounts are persisted in the account file. Usernames and emails are unique regardless of letter case, including while a request is pending. Account records use salted scrypt password hashes, and existing account files are migrated automatically. Set `NODE_ENV=test` to use in-memory, account-scoped order and conversation storage.

## Optional YouCan store integration

The integration is disabled until all four settings are present: `PUBLIC_APP_URL`, `YOUCAN_CLIENT_ID`, `YOUCAN_CLIENT_SECRET`, and `YOUCAN_TOKEN_ENCRYPTION_KEY`. Create an **external** (not embedded) app through a YouCan Partner account and register the exact redirect URI `https://<your-public-host>/integrations/youcan/callback`. Generate a 32-byte encryption key locally with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` and store it as a secret environment variable; do not put real credentials in `.env.example` or commit them. Configure the app with `read-orders`, `view-store-info`, `edit-rest-hooks`, and `delete-rest-hooks`. Production configuration requires an HTTPS public URL. The dashboard's **ربط YouCan** section starts the seller's OAuth authorization-code flow; tokens are encrypted with AES-256-GCM in the account data file and are never returned to the browser.

After authorization, YouCan order webhooks (`order.created`, `order.updated`, `order.paid`) are verified against the raw request body using the OAuth client secret and the documented HMAC-SHA256 signature. Delivery IDs are deduplicated and events are queued for processing after returning success. A manual sync is also available and paginates through orders created on or after the connection time; older history is not imported. GET requests retry transient failures and rate limits with bounded delays. YouCan's public docs do not specify a general numeric API quota; a 429 response is shown as a recoverable sync error. The dashboard shows recent errors and lets an administrator retry queued webhook events.

Imported orders retain the YouCan order ID, customer, normalized Moroccan phone, shipping address/city, item names and variants, quantities, prices, total, shipping fee, discount, payment method, and source. An order remains locally `awaiting_confirmation` on import. YouCan statuses are recorded separately as suggestions; shipped or fulfilled never means delivered locally. Remote changes are stored as a separate latest YouCan snapshot and never replace the local order fields. Data and status differences are exposed as conflicts, and an administrator can explicitly keep the local record; a later remote change raises the conflict again. Disconnecting removes stored webhook subscriptions when YouCan allows it, but keeps imported orders.

Official references: [YouCan OAuth](https://docs.youcan.shop/store-admin/introduction/oauth), [OAuth scopes](https://docs.youcan.shop/store-admin/introduction/oauth-scopes), [Store Admin API](https://docs.youcan.shop/store-admin/introduction/getting-started), [REST Hooks](https://docs.youcan.shop/store-admin/resthooks/overview), and [REST Hook subscription](https://docs.youcan.shop/store-admin/resthooks/subscribe). The application and integration tests use mocked responses. A connection to `zayroma.youcan.store` and a real-store test order have **not** been performed; complete OAuth setup and verify a controlled test order before relying on this integration in production. This application uses file-backed, single-instance storage, so run only one server instance and configure persistent storage and backups before production use.

The dashboard requires administrator login. Successful first-owner registration or approved-account login creates an eight-hour, HTTP-only, SameSite=Strict session cookie; production cookies also require HTTPS. Registration and failed logins are limited to five attempts per IP address per 15 minutes. Sessions end when the server restarts.

> Use synthetic customer data only. The local JSON file contains order and conversation details, including names, phone numbers, and addresses; these records are not encrypted. YouCan access and refresh tokens are encrypted separately. Do not enter provider credentials except in the server's secure environment configuration.

## Supported local behavior

- Use the internal console to create and manage COD orders from a fictional catalog with MAD prices. New orders require explicit confirmation before they can progress.
- Move orders through the guarded local statuses: awaiting confirmation, confirmed, processing, shipped, delivered, and cancelled.
- Create WhatsApp-style support conversations using normalized Moroccan phone numbers and simulate incoming WhatsApp messages in the admin console. Each incoming message gets an automatic response from the local Claude mock, which can answer basic questions about the prototype's catalog, COD, and simulated delivery; the WhatsApp mock records the simulated outbound reply.
- Transfer a conversation to an agent and record a manual agent reply. Automated replies stop after handoff.
- The statistics, customer list, order-status distribution, shipping counters, and activity summary are calculated from local order and conversation data. Profit and expense cards are explicitly illustrative estimates (50% product cost and 25 MAD delivery per delivered order), not real accounting data.
- Orders, conversations, and inventory persist across server restarts in each account's local JSON file. Store administrators cannot read or change another account's data; the site owner can select and manage any store from the dashboard.
- Use the REST API directly: public `GET /auth/session`, `GET /auth/setup`, `POST /auth/registration`, `POST /auth/login`, and `POST /auth/logout`; authenticated owner-only `GET /auth/registrations/pending`, `POST /auth/registrations/approve`, `POST /auth/registrations/reject`, and `GET /auth/stores`; authenticated `GET /products`, `GET /orders`, `POST /orders`, `POST /orders/:id/confirm`, `PATCH /orders/:id/status`, `GET /conversations`, `POST /conversations`, `POST /conversations/:id/messages`, `POST /conversations/:id/handoff`, and `POST /conversations/:id/replies`. Optional YouCan routes are authenticated `GET /integrations/youcan/status`, `POST /integrations/youcan/connect`, `POST /integrations/youcan/sync`, `POST /integrations/youcan/retry`, and `POST /integrations/youcan/disconnect`; YouCan calls the public signed `POST /integrations/youcan/webhook` endpoint and OAuth redirects to the public callback. The site owner can select a store using the `X-Store-Account` header; other accounts cannot switch stores. `/health` and the dashboard login page are public too.

## Tests and build

```powershell
npm.cmd test
npm.cmd run build
```

## Not connected or included

Real WhatsApp messaging, Claude API access, external delivery providers, email verification or recovery, and production database infrastructure remain out of scope. The optional YouCan connection becomes active only after the merchant grants OAuth access and the server has all required settings. The sample products, assistant responses, and other operational actions are local prototype behavior only.
