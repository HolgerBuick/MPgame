// The admin area: all worlds and players, and what players and browsers reported.
import { api, type AdminUser, type AdminWorld, type Numbers, type Report } from "../api";
import { GOALS, t } from "../i18n";
import { $, el } from "./dom";
import { errText, play, setScreen, showLobby, showPassword } from "../main";
import { account } from "./state";
import { when } from "./format";
import { btn } from "./sheets";

// ---- Admin: all worlds and players ----
let adminTab: "worlds" | "users" | "reports" | "numbers" = "worlds";
export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export async function showAdmin(tab = adminTab) {
  adminTab = tab;
  setScreen("admin");
  $("tabWorlds").classList.toggle("on", tab === "worlds");
  $("tabUsers").classList.toggle("on", tab === "users");
  $("tabReports").classList.toggle("on", tab === "reports");
  $("tabNumbers").classList.toggle("on", tab === "numbers");
  const body = $("adminBody");
  try {
    if (tab === "worlds") renderAdminWorlds(await api.admin.worlds());
    else if (tab === "users") renderAdminUsers(await api.admin.users());
    else if (tab === "reports") renderAdminReports(await api.admin.reports());
    else renderAdminNumbers(await api.admin.numbers());
  } catch (e) {
    body.replaceChildren(el("p", "err", esc(errText(e))));
  }
}

/** Runs an admin action, then shows the list again (or the error). */
export async function adminDo(action: () => Promise<unknown>, done = "") {
  try { await action(); await showAdmin(); if (done) toastAdmin(done); }
  catch (e) { alert(errText(e)); }
}
export const toastAdmin = (text: string) => $("adminBody").prepend(el("p", "note", esc(text)));

export function renderAdminWorlds(worlds: AdminWorld[]) {
  const parts: HTMLElement[] = [];
  if (worlds.length) {
    parts.push(btn(`🗑 ${t("deleteAll")} (${worlds.length})`, () => {
      if (confirm(t("confirmDelAll", worlds.length))) void adminDo(async () => {
        const r = await api.admin.deleteAllWorlds();
        return r;
      }, t("deletedN", worlds.length));
    }, false, "bigBtn red"));
  } else parts.push(el("p", "", t("noneYet")));
  for (const w of worlds) {
    const item = el("div", "item", `<b>${esc(w.name)}</b> · ${esc(w.code)}${w.players ? ` · 🟢 ${w.players} ${t("online")}` : ""}
      <div class="sub">${t("owner")}: ${esc(w.ownerName)} · ${t("members")}: ${esc(w.memberNames.join(", "))}<br>${t("created")}: ${when(w.created)}</div>`);
    const row = el("div", "row2");
    row.append(
      btn(`▶ ${t("enter")}`, () => play(w.code)),
      btn(`🗑 ${t("del")}`, () => { if (confirm(t("confirmDelWorld", w.name))) void adminDo(() => api.admin.deleteWorld(w.id)); }, false, "danger"),
    );
    item.append(row);
    parts.push(item);
  }
  $("adminBody").replaceChildren(...parts);
}

export function renderAdminUsers(list: AdminUser[]) {
  const parts: HTMLElement[] = [];
  for (const u of list) {
    const mine = u.id === account?.id;
    const item = el("div", "item", `<b>${esc(u.name)}</b>${u.admin ? '<span class="badge">Admin</span>' : ""}
      <div class="sub">${t("created")}: ${when(u.created)} · ${t("lastLogin")}: ${when(u.lastLogin)}<br>${t("worlds")}: ${esc(u.worlds.join(", ") || "—")}</div>`);
    const row = el("div", "row2");
    row.append(btn(t("changePw"), () => {
      if (mine) { showPassword(); return; }
      const pw = prompt(t("newPwFor", u.name));
      if (pw) void adminDo(() => api.admin.setPassword(u.id, pw), t("pwChanged"));
    }));
    if (!mine) {
      row.append(
        btn(u.admin ? t("removeAdmin") : t("makeAdmin"), () => void adminDo(() => api.admin.setAdmin(u.id, !u.admin))),
        btn(`🗑 ${t("del")}`, () => { if (confirm(t("confirmDelUser", u.name))) void adminDo(() => api.admin.deleteUser(u.id)); }, false, "danger"),
      );
    }
    item.append(row);
    parts.push(item);
  }
  $("adminBody").replaceChildren(...parts);
}
/** Ideas and problems from players, and errors from their browsers, newest first. */
export function renderAdminReports(list: Report[]) {
  const parts: HTMLElement[] = [];
  if (!list.length) parts.push(el("p", "", t("reportsNone")));
  else parts.push(btn(`🗑 ${t("clearReports")} (${list.length})`, () => void adminDo(() => api.admin.clearReports()), false, "bigBtn red"));
  for (const r of list) {
    const what = r.kind === "feedback" ? `💬 ${t("reportFeedback")}` : `⚠️ ${t("reportError")}`;
    parts.push(el("div", `item report ${r.kind}`, `<b>${what}</b>${r.name ? ` · ${esc(r.name)}` : ""}${r.world ? ` · ${esc(r.world)}` : ""}
      <div class="sub">${when(r.at)}</div><div class="text">${esc(r.text)}</div>`));
  }
  $("adminBody").replaceChildren(...parts);
}
/** How far players get, as bars (only sums, no names). */
export function renderAdminNumbers(n: Numbers) {
  const bars = (title: string, rows: [string, number][], unit: string) => {
    const max = Math.max(1, ...rows.map(([, c]) => c));
    const box = el("div", "item", `<b>${title}</b>`);
    for (const [label, c] of rows) box.append(el("div", "numRow", `<span>${esc(label)} ${unit}</span><i style="width:${Math.round(160 * c / max)}px"></i><b>${c}</b>`));
    return box;
  };
  const parts: HTMLElement[] = [
    el("p", "", t("numbersHint")),
    el("div", "item", `<b>${t("numPlayers", n.players)}</b><div class="sub">${t("numActive", n.active1, n.active7)}<br>${t("numWorlds", n.worlds, n.islands)}</div>`),
    bars(t("numGoals"), n.goals, "🎯"),
    bars(t("numLevels"), n.levels, "⭐"),
  ];
  if (n.stuck.length) parts.push(bars(t("numStuck"), n.stuck.map(([g, c]) => [`${t("goalN", g)}: ${GOALS[g - 1]?.title ?? ""}`, c]), ""));
  const s = (k: string) => n.totals[k] ?? 0;
  parts.push(el("div", "item", `<b>${t("numTotals")}</b><div class="sub">${t("numTotalsLine", s("harvest"), s("fish"), s("cook"), s("order"), s("water"))}</div>`));
  $("adminBody").replaceChildren(...parts);
}
$("adminBtn").onclick = () => void showAdmin("worlds");
$("adminBack").onclick = () => void showLobby();
$("tabWorlds").onclick = () => void showAdmin("worlds");
$("tabUsers").onclick = () => void showAdmin("users");
$("tabReports").onclick = () => void showAdmin("reports");
$("tabNumbers").onclick = () => void showAdmin("numbers");
