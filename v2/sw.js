const prefix = "hillcrest-preview-" + self.registration.scope + "-",
  name = prefix + "10";
const assets = [
  "./",
  "index.html",
  "app.mjs",
  "finance.mjs",
  "storage.mjs",
  "records.mjs",
  "style.css",
  "manifest.webmanifest",
  "192.png",
  "512.png",
];
self.oninstall = (e) =>
  e.waitUntil(
    caches
      .open(name)
      .then((c) =>
        c.addAll(assets.map((path) => new Request(path, { cache: "reload" }))),
      ),
  );
self.onmessage = (e) => {
  if (e.data === "activate") e.waitUntil(self.skipWaiting());
};
self.onactivate = (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (k.startsWith(prefix) && k !== name) await caches.delete(k);
      await clients.claim();
    })(),
  );
self.onfetch = (e) => {
  if (
    e.request.method === "GET" &&
    e.request.url.startsWith(self.registration.scope)
  )
    e.respondWith(
      caches
        .open(name)
        .then(
          async (c) =>
            (await c.match(e.request, { ignoreSearch: true })) ||
            fetch(e.request),
        ),
    );
};
