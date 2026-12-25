// "Today": the daily tasks, the event of the hour and the season, in one small line under the goal (a tap shows
// more), and the collection album in the menu. What counts and pays is decided by the server; this only shows it.
import {
  ALBUM, BADGES, ITEMS, SEASON_CROP, SEASON_ICON, TASKS, TASKS_BONUS, TASKS_PER_DAY, TIER_ICONS, WEEK_STATS, badgeCount, badgeKey,
  dayNumber, eventAt, pageKey, seasonEnds, seenKey, taskKeys, type ItemId, type RankRow, type Stats,
} from "@mpgame/shared";
import { badgeName, badgeWhat, eventText, itemName, pageName, seasonName, statText, t } from "../i18n";
import { currentSeason } from "../daytime";
import { $, el, show, toast } from "./dom";
import { account, game, stats, visit } from "./state";
import { list } from "./format";

/** A picture for each counter, for the short line. */
const STAT_ICON: Record<string, string> = {
  chop: "🪓", mine: "⛏", mineOre: "🔩", harvest: "🌾", till: "🟫", "sow:wheat": "🌱", "sow:carrot": "🥕",
  "sow:pumpkin": "🎃", "sow:season": "🌰", water: "💧", plantTree: "🌳", sell: "🪙", fish: "🎣", order: "📜", collect: "🥚", cook: "🍳", beach: "🐚", treasure: "🧭",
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
  // the visiting boat: how far today's wish is (✓ when whole)
  const wish = visit ? (Object.keys(visit.need) as ItemId[]) : [];
  const whole = wish.filter((k) => (visit!.have[k] ?? 0) >= visit!.need[k]!).length;
  const boat = wish.length ? `⛵ ${whole === wish.length ? "✓" : `${whole}/${wish.length}`}` : "";
  // two short lines: what I have to do today, and what is going on on the island
  const island = [boat, ev ? `${eventText(ev.kind)[0]} · ${t("eventLeft", t("minutes", left))}` : "", SEASON_ICON[season]];
  $("todayLine").textContent = [tasks.length ? short : "", island.filter(Boolean).join("  |  ")].filter(Boolean).join("\n");
  const more = $("todayMore");
  more.replaceChildren();
  if (tasks.length) {
    more.append(el("b", "", t("tasksTitle")));
    for (const x of tasks) {
      more.append(el("div", x.done ? "done" : "", `${x.done ? "✅" : STAT_ICON[x.def.stat] ?? "•"} ${statText(x.def.stat, x.def.n)} <span>${Math.min(x.n, x.def.n)}/${x.def.n} · 🎁 ${list(x.def.reward)}</span>`));
    }
    more.append(el("div", "hint", allDone ? t("tasksNone") : t("tasksAllHint", list(TASKS_BONUS))));
  }
  if (wish.length) more.append(el("div", "ev", t("visitLine", wish.map((k) => `${ITEMS[k].icon} ${Math.min(visit!.have[k] ?? 0, visit!.need[k]!)}/${visit!.need[k]}`).join(" · "))));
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

// ---- Badges: three steps each, paid by the server; here only shown ----
export function badgeParts(): HTMLElement[] {
  const grid = el("div", "badges");
  for (const b of BADGES) {
    const tier = stats[badgeKey(b.id)] ?? 0, n = badgeCount(stats, b), next = b.tiers[tier];
    const cell = el("button", `badge t${tier}`, `<b>${b.icon}</b><i>${tier ? TIER_ICONS[tier - 1] : ""}</i><small>${next ? `${n}/${next}` : "✅"}</small>`);
    cell.onclick = () => toast(next ? t("badgeTap", b.icon, badgeName(b.id), n, next, badgeWhat(b.id), TIER_ICONS[tier]) : `${b.icon} ${badgeName(b.id)}: ${t("badgeAll")} 🥇`);
    grid.append(cell);
  }
  return [el("h4", "", t("badgesTitle")), el("p", "", t("badgesHint")), grid];
}

// ---- The weekly leaderboard of this world (asked for when the menu opens) ----
let ranks: { list: RankRow[]; ends: number } | null = null;
export function setRanks(r: { list: RankRow[]; ends: number } | null) { ranks = r; }
const WEEK_ICON: Record<string, string> = { harvest: "🌾", fish: "🎣", cook: "🍳", order: "📜" };
export function rankParts(): HTMLElement[] {
  const now = game?.now() ?? Date.now();
  const days = ranks ? Math.ceil((ranks.ends - now) / 86_400_000) : 0;
  const head = el("h4", "", `${t("ranksTitle")}${ranks ? ` · ${days > 1 ? t("seasonLeft", days) : t("seasonLast")}` : ""}`);
  if (!ranks) return [head, el("p", "", t("ranksWait"))];
  const rows = [...ranks.list].sort((a, b) => b.xp - a.xp || b.level - a.level);
  const out: HTMLElement[] = [head, el("p", "", t("ranksHint"))];
  const table = el("div", "ranks");
  rows.forEach((r, k) => {
    const place = r.xp > 0 ? (["🥇", "🥈", "🥉"][k] ?? `${k + 1}.`) : "·";
    const row = el("div", `rank${r.id === account?.id ? " me" : ""}`,
      `<span class="pl">${place}</span><b></b><span class="lv">⭐${r.level} 🏅${r.badges}</span><span class="xp">${t("ranksXp", r.xp)}</span>`);
    row.querySelector("b")!.textContent = `${r.online ? "🟢 " : ""}${r.name}`; // names are typed by players: text only
    table.append(row);
  });
  out.push(table);
  if (rows.length < 2) out.push(el("p", "", t("ranksAlone")));
  else {
    const best = WEEK_STATS.map((k) => {
      const top = rows.reduce<RankRow | null>((m, r) => ((r.week[k] ?? 0) > (m?.week[k] ?? 0) ? r : m), null);
      return top ? `${WEEK_ICON[k]} ${top.name} (${top.week[k]})` : "";
    }).filter(Boolean);
    if (best.length) { const p = el("p", "rankBest"); p.textContent = t("ranksBest", best.join(" · ")); out.push(p); }
  }
  return out;
}
