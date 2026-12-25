// Minimal service worker: makes the app installable. It deliberately caches nothing,
// since every page is authenticated and must always come fresh from the server.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
