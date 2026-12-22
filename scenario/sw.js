/* 멸망의 각본: 마지막 독자 — Service Worker (network-first, offline fallback) */
const CACHE = "last-reader-v2.0.4";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        try {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
        } catch (err) {}
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
