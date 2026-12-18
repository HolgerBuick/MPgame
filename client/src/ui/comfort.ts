// Comfort: bigger text, ideas and problems sent to whoever runs the server, browser errors reported the same way,
// and the loading tips for the next start.
import { api } from "../api";
import { t } from "../i18n";
import { el, toast } from "./dom";
import { world } from "./state";

// ---- Bigger text: the whole interface (not the island) is drawn a bit larger ----
export const bigText = () => localStorage.getItem("bigText") === "1";
export function setBigText(on: boolean) {
  localStorage.setItem("bigText", on ? "1" : "0");
  document.body.classList.toggle("bigText", on);
  window.dispatchEvent(new Event("resize")); // the bottom bar's height changes: the camera inset follows
}
document.body.classList.toggle("bigText", bigText());

// ---- Ideas and problems: a short text, kept on the server for the admins ----
export function feedbackParts(): HTMLElement[] {
  const box = el("details", "help feedback", `<summary>${t("feedback")}</summary>`);
  const inner = el("div", "", `<p>${t("feedbackHint")}</p>`);
  const text = el("textarea");
  text.maxLength = 1000; text.rows = 4; text.placeholder = t("feedbackPh");
  const send = el("button", "bigBtn", t("feedbackSend"));
  send.onclick = async () => {
    const msg = text.value.trim();
    if (!msg) return;
    send.disabled = true;
    try {
      await api.feedback(msg, world.code);
      text.value = ""; box.open = false;
      toast(t("feedbackThanks"));
    } catch { toast(t("feedbackFail")); }
    send.disabled = false;
  };
  inner.append(text, send);
  box.append(inner);
  return [box];
}

// ---- Errors in the browser: sent to the server (a few per visit, each only once), so they can be fixed ----
const sent = new Set<string>();
function report(msg: string) {
  if (!api.hasToken() || sent.size >= 5 || sent.has(msg)) return;
  sent.add(msg);
  api.reportError(`${msg} · ${navigator.userAgent.slice(0, 120)}`);
}
window.addEventListener("error", (e) => {
  if (!e.message) return; // a file that didn't load: the boot screen says so
  report(`${e.message}${e.filename ? ` (${e.filename.split("/").pop()}:${e.lineno}:${e.colno})` : ""}`);
});
window.addEventListener("unhandledrejection", (e) => {
  const r = e.reason as { message?: string; stack?: string } | undefined;
  if ((r as { status?: number })?.status !== undefined) return; // an API answer (no connection …): not a bug
  report(`Unhandled: ${r?.message ?? String(e.reason)}`);
});

// ---- Loading tips: index.html shows one of these while the game loads next time (in the player's language) ----
localStorage.setItem("bootTips", t("bootTips"));
