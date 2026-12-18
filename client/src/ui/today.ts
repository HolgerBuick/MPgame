// "Today": the daily tasks, the event of the hour and the season, in one small line under the goal (a tap shows
// more), and the collection album in the menu. What counts and pays is decided by the server; this only shows it.
import {
  ALBUM, ITEMS, SEASON_CROP, SEASON_ICON, TASKS, TASKS_BONUS, TASKS_PER_DAY, dayNumber, eventAt, pageKey, seasonEnds,
  seenKey, taskKeys, type Stats,
} from "@mpgame/shared";
import { eventText, itemName, pageName, seasonName, statText, t } from "../i18n";
import { currentSeason } from "../daytime";
import { $, el, show, toast } from "./dom";
import { game, stats } from "./state";
import { list } from "./format";

/** A picture for each counter, for the short line. */
const STAT_ICON: Record<string, string> = {
  chop: "🪓", mine: "⛏", mineOre: "🔩", harvest: "🌾", till: "🟫", "sow:wheat": "🌱", "sow:carrot": "🥕",
  "sow:pumpkin": "🎃", "sow:season": "🌰", water: "💧", plantTree: "🌳", sell: "🪙", fish: "🎣", order: "📜", collect: "🥚", cook: "🍳",
};

/** Today's tasks of the player (empty until the server has picked them). */
export function todaysTasks(st: Stats = stats, now = game?.now() ?? Date.now()) {
  if (st.taskDay !== dayNumber(now)) return [];
  const out = [];
  for (let k = 0; k < TASKS_PER_DAY; k++) {
    const key = taskKeys(k), def = TASKS[st[key.which]];
    if (def) out.push({ def, n: st[key.count] ?? 0, done: !!st[key.done] });
  }
  return out;
}

export function renderToday() {
  const now = game?.now() ?? Date.now(), tasks = todaysTasks(stats, now), ev = eventAt(now), season = currentSeason(now);
  show("today", true); // the season is always there
  const allDone = tasks.length > 0 && tasks.every((x) => x.done);
  const short = allDone ? `📅 ✓✓✓` : `📅 ${tasks.map((x) => `${STAT_ICON[x.def.stat] ?? "•"} ${x.done ? "✓" : `${x.n}/${x.def.n}`}`).join(" · ")}`;
  const left = ev ? Math.max(1, Math.ceil((ev.until - now) / 60_000)) : 0;
  $("todayLine").textContent = [tasks.length ? short : "", ev ? `${eventText(ev.kind)[0]} · ${t("eventLeft", t("minutes", left))}` : "", SEASON_ICON[season]].filter(Boolean).join("  ");
  const more = $("todayMore");
  more.replaceChildren();
  if (tasks.length) {
    more.append(el("b", "", t("tasksTitle")));
    for (const x of tasks) {
      more.append(el("div", x.done ? "done" : "", `${x.done ? "✅" : STAT_ICON[x.def.stat] ?? "•"} ${statText(x.def.stat, x.def.n)} <span>${Math.min(x.n, x.def.n)}/${x.def.n} · 🎁 ${list(x.def.reward)}</span>`));
    }
    more.append(el("div", "hint", allDone ? t("tasksNone") : t("tasksAllHint", list(TASKS_BONUS))));
  }
  if (ev) more.append(el("div", "ev", `<b>${eventText(ev.kind)[0]}</b>: ${eventText(ev.kind)[1]} (${t("eventLeft", t("minutes", left))})`));
  // the season: how long it still lasts, and what season seeds grow into now
  const days = Math.ceil((seasonEnds(now) - now) / 86_400_000), crop = SEASON_CROP[season];
  more.append(el("div", "ev season", `<b>${SEASON_ICON[season]} ${seasonName(season)}</b> · ${days > 1 ? t("seasonLeft", days) : t("seasonLast")}<br>${t("seasonHint", `${ITEMS[crop].icon} ${itemName(crop)}`)}`));
}
$("today").classList.toggle("open", localStorage.getItem("todayOpen") === "1");
$("today").onclick = () => localStorage.setItem("todayOpen", $("today").classList.toggle("open") ? "1" : "0");
setInterval(() => { if (game) renderToday(); }, 20_000); // the event's minutes count down, events come and go

/** Something new in the album since the last update: say so. */
export function albumNews(before: Stats, after: Stats) {
  for (const p of ALBUM) for (const k of p.items) {
    if (after[seenKey(k)] && !before[seenKey(k)]) toast(t("albumNew", `${ITEMS[k].icon} ${itemName(k)}`));
  }
}

/** The album for the menu: one row per page, unknown things as ❔. */
export function albumParts(): HTMLElement[] {
  const parts: HTMLElement[] = [el("h4", "", t("album")), el("p", "", t("albumHint"))];
  for (const p of ALBUM) {
    const full = !!stats[pageKey(p.id)];
    const icons = p.items.map((k) => (stats[seenKey(k)] ? `<span title="${itemName(k)}">${ITEMS[k].icon}</span>` : `<span class="unseen">❔</span>`)).join("");
    parts.push(el("div", `albumPage${full ? " full" : ""}`, `<b>${p.icon} ${pageName(p.id)}</b><span class="icons">${icons}</span><small>${full ? "✅" : `🎁 ${list(p.reward)}`}</small>`));
  }
  return parts;
}
