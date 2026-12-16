// Keep the practice page independent of the other apps on this origin.
const cachePrefix = "personal-logic-practice:" + self.registration.scope + ":v";
const cacheName = cachePrefix + "17";
const files = new Set([
  "logic.html",
  "logic.webmanifest",
  "assets/logic-icon.svg",
  "assets/logic-owl.svg",
  "assets/logic-192.png",
  "assets/logic-180.png",
  "assets/logic-512.png",
  "assets/logic-lessons-01.js",
  "assets/logic-lessons-10.js",
  "assets/logic-lessons-19.js",
  "assets/logic-checks.js",
  "assets/logic-skill-0.js",
  "assets/logic-skill-1.js",
  "assets/logic-skill-2.js",
  "assets/logic-core.js",
  "assets/logic-merge.js",
  "assets/logic-sync.js",
  "assets/logic-rules.js",
  "assets/logic-guide.js",
  "assets/logic-open-cases.js",
  "assets/logic-open-hints.js",
  "assets/logic-open.js",
  "assets/logic-app.js",
  "assets/logic.css"
].map(path => new URL(path, self.location.href).href));

self.addEventListener("install", event => {
  // Only activate after the entire set is available. Let open sessions finish.
  const requests = Array.from(files, url => new Request(url, { cache: "reload", redirect: "error" }));
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(requests)));
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    const old = names.filter(name => name.startsWith(cachePrefix) && name !== cacheName);
    await Promise.all(old.map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const { request } = event;
  if (request.method !== "GET" || request.headers.has("range")) return;
  const url = new URL(request.url);
  url.search = "";
  url.hash = "";
  const key = url.href;
  if (!files.has(key)) return;

  const network = fetch(request);
  event.waitUntil(network.then(response => {
    if (response.status !== 200 || response.redirected) return;
    const copy = response.clone();
    return caches.open(cacheName).then(cache => cache.put(key, copy));
  }).catch(() => {
    // A failed refresh must not prevent using the existing offline copy.
  }));

  event.respondWith((async () => {
    const response = await network.catch(() => null);
    if (response && response.status < 500) return response;
    const saved = await caches.match(key, { cacheName });
    return saved || response || Response.error();
  })());
});
