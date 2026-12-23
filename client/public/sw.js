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

// ---- Reminders (push): the server sends what and how many (server/src/push.ts); the words are made here ----
const PUSH_TEXT = {
  de: {
    ripe: ["🌾 Erntezeit auf deiner Insel", "Auf „{w}“ sind {n} Pflanzen reif."],
    animals: ["🐔 Deine Tiere warten", "Auf „{w}“ haben {n} Tiere etwas für dich."],
    daily: ["🎁 Dein Tagesgeschenk wartet", "Tag {n} in Folge – auf „{w}“ liegt es bereit."],
  },
  en: {
    ripe: ["🌾 Harvest time on your island", "{n} crops are ripe on „{w}“."],
    animals: ["🐔 Your animals are waiting", "{n} animals on „{w}“ have something for you."],
    daily: ["🎁 Your daily gift is waiting", "Day {n} in a row – it is ready on „{w}“."],
  },
};
/** Title and text of a reminder (also used by the tests). */
function pushText(d) {
  const lang = d.lang === "de" ? "de" : "en";
  const pair = PUSH_TEXT[lang][d.k] || PUSH_TEXT[lang].daily;
  const fill = (s) => s.replace("{w}", String(d.world || "")).replace("{n}", String(d.n || ""));
  return { title: fill(pair[0]), body: fill(pair[1]) };
}
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { /* not ours */ }
  const { title, body } = pushText(d);
  e.waitUntil(self.registration.showNotification(title, {
    body, icon: "/icon-192.png", badge: "/icon-192.png", tag: "insel", // a newer one replaces an older one
    data: { url: d.code ? `/?play=${encodeURIComponent(d.code)}` : "/" },
  }));
});
// A tap on the reminder: back into the game (an open window is used, else a new one), straight into that world.
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    const open = list.find((c) => "focus" in c);
    if (open) { if ("navigate" in open) open.navigate(url).catch(() => {}); return open.focus(); }
    return self.clients.openWindow(url);
  }));
});
