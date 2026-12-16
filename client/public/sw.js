// Service worker: makes the game installable. It caches nothing (the game needs the server anyway,
// and updates must show up at once); it only shows a friendly page when there is no connection, which retries every 3 s
// (e.g. while the server restarts for an update).
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  if (e.request.mode !== "navigate") return; // everything else goes to the network as usual
  e.respondWith(fetch(e.request).catch(() => new Response(
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<body style="background:#14181f;color:#eee;font-family:system-ui;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;text-align:center">' +
    '<div><p style="font-size:48px;margin:0">🏝️</p><p>Keine Verbindung – bitte Internet prüfen.<br>No connection – please check your internet.</p>' +
    '<script>setTimeout(function () { location.reload(); }, 3000)</script>' +
    '<button onclick="location.reload()" style="font-size:16px;padding:10px 16px;border:0;border-radius:8px;background:#3d7de0;color:#fff">↻</button></div>',
    { headers: { "content-type": "text/html; charset=utf-8" } },
  )));
});
