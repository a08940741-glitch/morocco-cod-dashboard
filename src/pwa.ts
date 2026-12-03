// Progressive Web App assets: makes the dashboard installable on Android, iPhone and desktop.

export const pwaVersion = "v2";

export const webManifest = {
  id: "/",
  name: "Morocco COD — لوحة الإدارة",
  short_name: "Morocco COD",
  description: "إدارة طلبات الدفع عند الاستلام: الطلبات، المنتجات، الزبناء والمصاريف.",
  lang: "ar",
  dir: "rtl",
  start_url: "/?source=pwa",
  scope: "/",
  display: "standalone",
  display_override: ["window-controls-overlay", "standalone"],
  orientation: "any",
  background_color: "#f3f7fd",
  theme_color: "#f3f7fd",
  categories: ["business", "productivity"],
  icons: [
    { src: "/icons/icon-192.png?v=2", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "/icons/icon-512.png?v=2", sizes: "512x512", type: "image/png", purpose: "any" },
    { src: "/icons/icon-maskable-512.png?v=2", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ],
};

export const pwaIconFiles = ["icon.svg", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "apple-touch-icon.png"] as const;

// The service worker caches only the public app shell (page, manifest, icons). API data is never cached:
// orders and customers always come live from the server, so nothing goes stale or leaks.
export const serviceWorkerJs = `
const CACHE = "morocco-cod-shell-${pwaVersion}";
const SHELL = ["/", "/manifest.webmanifest",${pwaIconFiles.map((f) => `"/icons/${f}"`).join(", ")}];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    // Network first so the newest version always loads; cached page when offline.
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && url.pathname === "/") {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put("/", copy));
          }
          return response;
        })
        .catch(() => caches.match("/")),
    );
    return;
  }

  if (SHELL.includes(url.pathname)) {
    event.respondWith(caches.match(url.pathname).then((cached) => cached || fetch(request)));
  }
});
`;
