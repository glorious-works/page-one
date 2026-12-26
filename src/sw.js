// Keeps the whole app on the computer, so it opens and does everything without wifi.
// The build fills in the version and the list of files (see vite.config.ts).
const VERSION = "{{version}}";
const FILES = /* {{files}} */ [];

const HOME = new URL("./", self.location).pathname;
// Named after this app's address, because the other apps on the site share the same storage.
const PREFIX = `${HOME} `;
const CACHE = PREFIX + VERSION;

// All of it or none of it. "reload" goes past the browser's own cache, which may be out of date.
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: "reload" })))),
  );
  // It doesn't ask to take over early. A new version waits until every window is closed, so the
  // app never changes while she's writing.
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || !url.pathname.startsWith(HOME)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const kept = await cache.match(request.mode === "navigate" ? HOME : request, { ignoreSearch: true });
      return kept ?? fetch(request);
    })(),
  );
});
