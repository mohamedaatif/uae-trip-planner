// Cache only this release's static files. Never intercept database, login or map traffic.
const VERSION = "2.2.1";
const PREFIX = "uae-trip-shell-";
const CACHE = PREFIX + VERSION;
const shell = [
  "index.html", "manifest.webmanifest", "assets/trip.svg",
  "assets/app.css?v=" + VERSION, "assets/app.js?v=" + VERSION,
  "assets/leaflet/leaflet.css", "assets/leaflet/leaflet.js", "data/seed.json"
];
const absolute = path => new URL(path, self.registration.scope).href;
const files = new Set(shell.map(absolute));
self.addEventListener("install", event => event.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll(shell.map(path => new Request(absolute(path), {cache:"reload"})));
  await self.skipWaiting();
})()));
self.addEventListener("activate", event => event.waitUntil((async () => {
  for (const key of await caches.keys()) {
    if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
  }
  await self.clients.claim();
})()));
self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  url.search = "";
  url.hash = "";
  const page = req.mode === "navigate" && [absolute("."),absolute("index.html")].includes(url.href);
  if (!page && !files.has(req.url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (page) {
      try {
        const response = await fetch(req, {signal:AbortSignal.timeout(4500)});
        if (response.ok) return response;
      } catch {}
    }
    return await cache.match(page ? absolute("index.html") : req) || fetch(req);
  })());
});
