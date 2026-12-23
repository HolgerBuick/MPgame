// Reminders on the phone (push), switched on per device in the menu. The server decides when one is sent
// (server/src/push.ts: at most one a day, in the daytime, not while playing); the service worker shows it (sw.js).
import { api } from "../api";
import { lang } from "../i18n";

export const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
/** An iPhone or iPad in the browser: there, reminders only work once the game was added to the home screen. */
export const needsHomeScreen = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) && !(navigator as Navigator & { standalone?: boolean }).standalone;
export const pushOn = () => localStorage.getItem("push") === "1";

/** The server's key, as the browser wants it (base64url → bytes). */
function keyBytes(b64: string) {
  const s = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}
async function current() {
  const reg = await navigator.serviceWorker.ready;
  return { reg, sub: await reg.pushManager.getSubscription() };
}

/** Switch reminders on or off for this device. */
export async function setPush(on: boolean): Promise<"on" | "off" | "denied" | "fail"> {
  try {
    if (!on) {
      localStorage.setItem("push", "0");
      const { sub } = await current();
      if (sub) { await api.pushOff(sub.endpoint).catch(() => {}); await sub.unsubscribe(); }
      return "off";
    }
    if ((await Notification.requestPermission()) !== "granted") return "denied";
    const { reg, sub: old } = await current();
    const { key } = await api.push();
    const sub = old ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
    await api.pushOn(sub.toJSON(), lang, new Date().getTimezoneOffset());
    localStorage.setItem("push", "1");
    return "on";
  } catch {
    return "fail";
  }
}

/** After logging in: tell the server again that this device wants reminders (for this account now). */
export async function syncPush() {
  if (!pushOn() || !pushSupported() || Notification.permission !== "granted") return;
  try {
    const { sub } = await current();
    if (sub) await api.pushOn(sub.toJSON(), lang, new Date().getTimezoneOffset());
  } catch { /* next time */ }
}

/** Logging out: this device stops getting the account's reminders (the switch stays, for the next login). */
export async function pushLogout() {
  if (!pushOn() || !pushSupported()) return;
  try { const { sub } = await current(); if (sub) await api.pushOff(sub.endpoint); } catch { /* not important */ }
}
