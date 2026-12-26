/* MuseTube Service Worker
 *
 * Versioning / update policy:
 * - Bump SW_VERSION whenever this file or PRECACHE_URLS changes. A new
 *   version installs in the background, takes over immediately
 *   (skipWaiting + clients.claim), and activate deletes every old cache,
 *   so users never get stuck on a stale shell.
 * - HTML is network-first and page HTML is never cached, so a new deploy
 *   is visible on the next navigation even before the SW updates.
 *
 * Cache strategy (kept deliberately conservative so playback/auth never break):
 * - Navigations: network-first; when offline, serve the precached /offline page.
 * - /_next/static/*, /icons/*, manifest, apple-touch-icon: stale-while-revalidate
 *   (Next static assets are content-hashed, so this cannot serve stale code).
 * - Everything else — /api/*, /mcp, /media/* (video files, HLS), Range
 *   requests, non-GET, cross-origin — is NOT intercepted: it goes straight
 *   to the network exactly as before. Video seeking (Range) and uploads
 *   therefore behave identically to the non-PWA site.
 */
const SW_VERSION = "v1";
const SHELL_CACHE = `musetube-shell-${SW_VERSION}`;
const STATIC_CACHE = `musetube-static-${SW_VERSION}`;
const PRECACHE_URLS = [
  "/offline",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== SHELL_CACHE && key !== STATIC_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  if (request.headers.has("range")) return; // video seeking: never intercept

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/media/") ||
    url.pathname === "/mcp"
  ) {
    return; // API / streaming: network only, exactly as before
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(SHELL_CACHE);
        return (await cache.match("/offline")) || Response.error();
      })
    );
    return;
  }

  const isStatic =
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/apple-touch-icon.png" ||
    url.pathname === "/manifest.webmanifest";
  if (isStatic) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(STATIC_CACHE);
        const cached = await cache.match(request);
        const network = fetch(request)
          .then((response) => {
            if (response.ok) cache.put(request, response.clone());
            return response;
          })
          .catch(() => cached);
        return cached || network;
      })()
    );
  }
  // All other requests: no interception (default browser fetch).
});
