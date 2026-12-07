const CACHE_NAME = "koma-dobutsu-v10";
const CACHE_PREFIX = "koma-dobutsu-";
const BUILD_ASSETS = [];
const ROOT = new URL("./", self.registration.scope);
const INDEX_URL = new URL("./index.html", ROOT).href;
const CORE_FILES = [...new Set([
  "./",
  "./index.html",
  "./gpu-check.html",
  "./manifest.webmanifest",
  "./assets/icon.svg",
  "./assets/icon-maskable.svg",
  "./assets/apple-touch-icon.png",
  ...BUILD_ASSETS
])].map(path => new URL(path, ROOT).href);

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(CORE_FILES);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
        .map(key => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;

  const requestUrl = new URL(request.url);
  if (requestUrl.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);

    if (request.mode === "navigate") {
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          try {
            await cache.put(request, response.clone());
            await cache.put(INDEX_URL, response.clone());
          } catch {}
        }
        return response;
      } catch {
        const exact = await cache.match(request);
        if (exact) return exact;
        const fallback = await cache.match(INDEX_URL);
        if (fallback) return fallback;
        return new Response(
          "オフラインです。インターネット接続後に再読み込みしてください。",
          { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } }
        );
      }
    }

    const cached = await cache.match(request);
    if (cached) return cached;

    try {
      const response = await fetch(request);
      if (response && response.ok && response.type !== "opaque") {
        try { await cache.put(request, response.clone()); } catch {}
      }
      return response;
    } catch {
      return new Response(
        "このファイルはまだオフラインキャッシュにありません。",
        { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } }
      );
    }
  })());
});
