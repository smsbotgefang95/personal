// Only the travel page and its own static dependencies are available offline.
const cacheName = "italy-itinerary-v1";
const page = new URL("traveling.html", self.location).href;
self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    const response = await fetch(page, {cache:"reload"});
    if (!response.ok) throw new Error("Itinerary unavailable");
    const html = await response.clone().text();
    const files = [...html.matchAll(/(?:src|href)="(assets\/(?:site-nav|traveling-)[^"]+)"/g)];
    await cache.addAll(files.map(match => match[1]));
    await cache.put(page, response);
  })());
});

self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  const itinerary = url.pathname === "/traveling.html";
  if (!itinerary && !/^\/assets\/(site-nav\.|traveling-|travel-places\/)/.test(url.pathname)) return;
  const key = itinerary ? page : request;
  const result = fetch(request);
  const cache = caches.open(cacheName);
  event.waitUntil(result.then(response => {
    if (response.ok && !response.redirected) {
      const copy = response.clone();
      return cache.then(store => store.put(key, copy));
    }
  }).catch(() => {}));
  event.respondWith(result.catch(async error => {
    const saved = await (await cache).match(key);
    if (!saved) throw error;
    return saved;
  }));
});
