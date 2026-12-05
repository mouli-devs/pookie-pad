/**
 * Pookie Pad — Service Worker
 * Caches app shell only, never caches Socket.IO traffic
 */

const CACHE_NAME = "pookie-pad-v1";
const APP_SHELL = [
  "/",
  "/index.html",
  "/css/base.css",
  "/css/themes.css",
  "/css/chat.css",
  "/css/doodle.css",
  "/js/app.js",
  "/js/settings.js",
  "/js/effects.js",
  "/js/stickers.js",
  "/js/doodle.js",
  "/js/chat-ui.js",
  "/js/socket-client.js",
  "/manifest.webmanifest",
  "/icons/icon.svg",
  "https://fonts.googleapis.com/css2?family=Baloo+2:wght@400;600;700;800&family=Fredoka:wght@400;500;600;700&family=Nunito:wght@400;500;600;700;800&family=Caveat:wght@400;500;600;700&display=swap",
];

// Install - cache app shell
self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      console.log("[SW] Caching app shell");
      return cache.addAll(APP_SHELL.map(url => new Request(url, { credentials: "same-origin" })));
    }).then(() => self.skipWaiting())
  );
});

// Activate - clean old caches
self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys => {
      return Promise.all(
        keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch - serve from cache, fallback to network
self.addEventListener("fetch", event => {
  const { request } = event;
  const url = new URL(request.url);

  // Never cache Socket.IO or API requests
  if (url.pathname.startsWith("/socket.io") || url.pathname.startsWith("/healthz")) {
    return;
  }

  // Only cache GET requests
  if (request.method !== "GET") {
    return;
  }

  // Skip cross-origin requests (except Google Fonts)
  if (url.origin !== location.origin && !url.origin.includes("fonts.googleapis.com") && !url.origin.includes("fonts.gstatic.com")) {
    return;
  }

  event.respondWith(
    caches.match(request).then(cachedResponse => {
      if (cachedResponse) {
        // Serve from cache, update in background
        event.waitUntil(
          fetch(request).then(networkResponse => {
            if (networkResponse.ok) {
              caches.open(CACHE_NAME).then(cache => cache.put(request, networkResponse.clone()));
            }
          }).catch(() => {})
        );
        return cachedResponse;
      }

      // Not in cache, fetch from network
      return fetch(request).then(networkResponse => {
        // Cache successful responses
        if (networkResponse.ok) {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, responseClone));
        }
        return networkResponse;
      }).catch(() => {
        // Offline fallback for HTML
        if (request.headers.get("accept")?.includes("text/html")) {
          return caches.match("/index.html");
        }
        // For other resources, return a generic offline response
        return new Response("Offline", { status: 503, statusText: "Service Unavailable" });
      });
    })
  );
});

// Handle messages from clients
self.addEventListener("message", event => {
  if (event.data === "skipWaiting") {
    self.skipWaiting();
  }
});