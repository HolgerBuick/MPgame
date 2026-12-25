// The page: screens (login, lobby, game), starting and leaving a world, the server's messages, install button.
// The parts of the playing screen live in ui/ (top bar, action bar, sheets, rewards, admin).
import { BADGE_BY_ID, ITEMS, PROJECT_BY_ID, TASKS, TIER_ICONS, levelOf } from "@mpgame/shared";
import { ApiError, api } from "./api";
import { startGame } from "./game";
import { badgeName, lang, otherLang, switchLang, pageName, projectGood, projectName, statText, t, tr } from "./i18n";
import { $, el, show, toast, toastAction } from "./ui/dom";
import {
  account, built, game, inv, setAccount, setArmed, setGame, setGoalPending, setInv, setOrders, setSheet, setStats,
  room, setRoom, setTileIcons, setWaiting, setWorld, sheet, stats, world, setMarketTab, setVisit, setBoard,
} from "./ui/state";
import { flyGains, renderChips, renderFly, showNotice, xpFloat } from "./ui/hud";
import { list } from "./ui/format";
import { celebrate, parties, showParty, clearParties, dailyOpened, offerDaily, releaseDaily, renderGoal, renderReady, welcomeBack } from "./ui/rewards";
import { applyCalm } from "./motion";
import { startMusic, stopMusic } from "./music";
import { albumNews, renderToday, setRanks } from "./ui/today";
import { news, tick } from "./ui/ticker";
import { renderActions, renderMode, showActions } from "./ui/actions";
import { closeSheet, openSheet, renderSheet } from "./ui/sheets";
import "./ui/admin"; // the admin area wires its own buttons
import { fullHelp } from "./ui/comfort";
import { pushLogout, syncPush } from "./ui/remind";

document.documentElement.lang = lang;
// Static texts in the page: data-i18n (text), data-i18n-ph (placeholder), data-i18n-title (tooltip).
document.querySelectorAll<HTMLElement>("[data-i18n]").forEach((e) => (e.textContent = t(e.dataset.i18n as never)));
document.querySelectorAll<HTMLInputElement>("[data-i18n-ph]").forEach((e) => (e.placeholder = t(e.dataset.i18nPh as never)));
document.querySelectorAll<HTMLElement>("[data-i18n-title]").forEach((e) => (e.title = t(e.dataset.i18nTitle as never)));
document.querySelectorAll(".version").forEach((e) => (e.textContent = `${t("version")}: ${built.toLocaleString(lang)}`));

type Screen = "login" | "lobby" | "game" | "password" | "admin";
export function setScreen(s: Screen) {
  show("login", s === "login");
  show("lobby", s === "lobby");
  show("pwPanel", s === "password");
  show("admin", s === "admin");
  show("hud", s === "game");
  show("bottom", s === "game");
  if (s !== "game") { closeSheet(); showActions(null); }
}

let lobbyRetry = 0;
export const errText = (e: unknown) => tr((e as Error).message);

export async function showLobby(message = "") {
  clearTimeout(lobbyRetry);
  setScreen("lobby");
  $("msg").textContent = message;
  try {
    const me = setAccount(await api.me());
    if (me.mustChange) { showPassword(); return; }
    $("meName").textContent = `👤 ${me.name}`;
    show("adminBtn", me.admin);
    const worlds = await api.worlds();
    void syncPush();
    // a tapped reminder opens "/?play=CODE": straight into that world
    const want = new URLSearchParams(location.search).get("play");
    if (want) history.replaceState(null, "", "/");
    if (want && worlds.some((w) => w.code === want)) { play(want); return; }
    const box = $("worlds");
    if (!worlds.length) { box.replaceChildren(el("p", "", t("noWorlds"))); return; }
    box.replaceChildren(...worlds.map((w) => {
      const b = el("button", "secondary");
      b.textContent = `${w.name} · ${w.code} · ${w.players} ${t("online")}`;
      b.onclick = () => play(w.code);
      return b;
    }));
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) { api.logout(); setScreen("login"); return; } // the login really is invalid
    if (e instanceof ApiError && e.message === "mustChange") { showPassword(); return; }
    // No answer (e.g. the server is restarting for an update): keep the login and try again shortly.
    $("msg").textContent = t("retrying");
    lobbyRetry = window.setTimeout(() => { if (!game) void showLobby(message); }, 3000);
  }
}

/** The "taken down – undo" toast showing now (replaced by the next one). */
let removedToast: HTMLElement | null = null;

export function play(code: string) {
  code = code.trim().toUpperCase();
  if (!code) return;
  const lastSeen = Number(localStorage.getItem(`seen:${code}`)) || 0; // before it is updated below
  setScreen("game");
  setArmed(null);
  setWaiting(0);
  show("mode", false);
  setInv({});
  setStats({});
  setWorld({ name: "", code });
  setGoalPending(false);
  renderChips(true);
  setGame(startGame($("game"), api.token, code, {
    onWorld: (name, c) => { setWorld({ name, code: c }); if (sheet === "menu") renderSheet(); },
    onTileIcons: (icons) => setTileIcons(icons),
    onSelect: showActions,
    onInv: (items, st, r) => {
      const first = !Object.keys(stats).length && !Object.keys(inv).length;
      if (r) {
        // more room (a storehouse built, a trailer or plane got): say so, with what gave it
        const grew = r.size - room.size;
        if (!first && grew > 0) {
          const why = r.stores > room.stores ? "🏚" : r.plane && !room.plane ? "✈️" : r.trailer && !room.trailer ? "🛞" : "🎒";
          toast(t("roomGrew", why, grew, r.size));
        }
        setRoom(r);
      }
      if (!first) { flyGains(inv, items); xpFloat(levelOf(st).xp - levelOf(stats).xp); albumNews(stats, st); }
      setInv(items); setStats(st); renderChips(first); renderGoal(); renderSheet(); renderActions(); renderMode(); renderReady();
      renderToday();
    },
    onReward: (r) => {
      if (r.why === "level") celebrate({ icon: "⭐", title: t("levelTitle", r.level ?? 1), sub: t("levelSub"), gives: r.gives, sound: "levelUp" });
      else if (r.why === "goal") {
        setGoalPending(false);
        celebrate({ icon: "🎯", title: t("goalTitle"), sub: "", gives: r.gives, sound: "fanfare" });
        releaseDaily();
      }
      else if (r.why === "sold") { toast(t("boardSold", r.gives.coins ?? 0), 6000); play("coins"); }
      else if (r.why === "visit") celebrate({ icon: "⛵", title: t("visitGot"), sub: t("visitShopHint"), gives: r.gives, sound: "gift" });
      else if (r.why === "daily") dailyOpened(r.streak ?? 1, r.gives);
      else if (r.why === "task") {
        const def = TASKS[r.task ?? -1];
        celebrate({ icon: "📅", title: t("taskDone"), sub: def ? statText(def.stat, def.n) : "", gives: r.gives, sound: "fanfare" });
      } else if (r.why === "tasks") celebrate({ icon: "🏆", title: t("tasksAll"), sub: t("tasksNone"), gives: r.gives, sound: "levelUp" });
      else if (r.why === "album") celebrate({ icon: "📖", title: t("albumPage"), sub: pageName(r.page ?? ""), gives: r.gives, sound: "gift" });
      else if (r.why === "project") {
        const def = PROJECT_BY_ID[r.project ?? "lighthouse"], name = projectName(def.id), done = (r.stage ?? 0) >= def.stages.length;
        celebrate({ icon: def.icon, title: done ? t("projectDone", name) : t("projectStageDone", name, r.stage ?? 1), sub: r.share ? t("projectShare", r.share) : t("projectThanks"), gives: r.gives, sound: "levelUp" });
      } else if (r.why === "bottle") {
        // where the chest is from here: "23 tiles to the east"
        const me = game?.mapInfo().me, dx = (r.x ?? 0) + 0.5 - (me?.x ?? 0), dy = (r.y ?? 0) + 0.5 - (me?.y ?? 0);
        const dir = t("dirs").split("|")[Math.round(((Math.atan2(dy, dx) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8];
        celebrate({ icon: "🍾", title: t("bottleTitle"), sub: `${t("bottleSub")} ${me ? t("treasureHint", Math.round(Math.hypot(dx, dy)), dir) : ""}`,
          sound: "gift", button: t("showMap"), onButton: () => { parties.shift(); showParty(); openSheet("map"); } });
      } else if (r.why === "treasure") {
        celebrate({ icon: "🧭", title: t("treasureTitle"), sub: t("treasureSub"), gives: r.gives, sound: "fanfare" });
      } else if (r.why === "badge") {
        const got = r.badges ?? [], one = got.length === 1 ? got[0] : null;
        const line = got.map((b) => `${TIER_ICONS[b.tier - 1]} ${BADGE_BY_ID[b.id]?.icon ?? ""} ${badgeName(b.id)}`).join(" · ");
        celebrate({ icon: one ? TIER_ICONS[one.tier - 1] : "🏅", title: one ? t("badgeGot") : t("badgesGot", got.length), sub: line, gives: r.gives, sound: "fanfare" });
      }
    },
    onDaily: (d) => offerDaily(d.streak),
    onToast: toast,
    onFull: fullHelp,
    onInfo: (text) => toast(text, 6000),
    onQueue: (n) => { setWaiting(n); renderMode(); },
    onFollow: (following) => show("centerBtn", !following),
    onClose: (reason) => { leave(); void showLobby(reason); },
    onNotice: (n, old) => showNotice(n, old),
    onOpen: (kind, i) => {
      if (kind === "project") { // a finished building says what it does; the one being built opens its market tab
        const b = game?.built().find((x) => x.site === i);
        if (b) return void toast(`${PROJECT_BY_ID[b.id].icon} ${projectName(b.id)}: ${projectGood(b.id)}`, 6000);
        setMarketTab("project");
        toast(t("projectAt", projectName(game?.project()?.id ?? "lighthouse")));
      }
      if (kind === "visit") setMarketTab("visit");
      setSheet(null); // (re)open, also if it was open
      openSheet("market");
    },
    onGift: (g) => {
      const what = `${g.n} ${ITEMS[g.item].icon}`;
      if (g.to === account?.id) toast(t("giftGot", g.fromName, what));
      else if (g.from === account?.id) toast(t("giftSent", game?.mapInfo().players.find((p) => p.id === g.to)?.name ?? "", what));
      else tick(t("tickerGift", g.fromName, game?.mapInfo().players.find((p) => p.id === g.to)?.name ?? "?"));
    },
    onProject: () => { if (sheet === "market") renderSheet(); },
    onBoard: (offers) => { setBoard(offers); if (sheet === "market") renderSheet(); },
    onVisit: (v) => { setVisit(v); renderToday(); if (sheet === "market") renderSheet(); },
    onNews: (n) => news(account?.id, n),
    onRanks: (r) => { setRanks(r); if (sheet === "menu") renderSheet(); },
    onReconnect: (trying) => show("reconnect", trying),
    onRide: () => { renderChips(); renderSheet(); renderActions(); },
    onVehicles: () => { if (sheet) renderSheet(); renderActions(); },
    onOrders: (list, done) => {
      setOrders(list);
      if (done) toast(done.who === account?.id ? t("youDelivered", done.order.reward) : t("orderDone", done.name, `${done.order.n} ${ITEMS[done.order.item].icon}`, done.order.reward));
      if (sheet === "market") renderSheet();
    },
    onRemoved: (n, gives) => {
      // one toast for a whole row taken down: the newest replaces the one before
      removedToast?.remove();
      removedToast = toastAction(n > 1 ? t("removedN", n, list(gives)) : t("removed1", list(gives)), t("undo"), () => game?.unremove(), 8000);
    },
    onMoved: (items, into) => {
      const where = into === "bag" ? "🎒" : "🗑";
      // thrown away by mistake? it can be taken back for a little while (UNDO_MS on the server)
      if (into === "gone") toastAction(`${list(items)} → ${where}`, t("undo"), () => game?.undrop());
      else toast(`${list(items)} → ${where}`);
    },
  }));
  renderFly();
  setTimeout(() => { if (game && world.code === code) welcomeBack(lastSeen); }, 2500); // once the crops are known
  startMusic();
  // (no menu over a new player's island: the goal at the top and the 👇 arrow show the first steps; help is in ☰)
  localStorage.setItem("helpSeen2", "1");
}

export function leave() {
  markSeen();
  stopMusic();
  game?.destroy();
  setGame(null);
  // nothing of this world may show up on the next screen or in the next one
  clearParties();
  setRanks(null);
  setOrders([]);
  setVisit(null);
  setBoard([]);
}

/** When I was last in this world (for the "welcome back" card). */
function markSeen() { if (game && world.code) localStorage.setItem(`seen:${world.code}`, String(Date.now())); }
setInterval(markSeen, 15_000);
window.addEventListener("pagehide", markSeen);

// ---- Login, new account, password ----
async function enter(kind: "login" | "register") {
  const name = $<HTMLInputElement>("name").value.trim(), pw = $<HTMLInputElement>("password").value;
  if (!name || !pw) { $("loginMsg").textContent = t("fillIn"); return; }
  $("loginMsg").textContent = "";
  try {
    const me = setAccount(kind === "login" ? await api.login(name, pw) : await api.register(name, pw));
    $<HTMLInputElement>("password").value = "";
    if (me.mustChange) showPassword(); else await showLobby();
  } catch (e) {
    $("loginMsg").textContent = e instanceof ApiError && e.status === 0 ? t("retrying") : errText(e);
  }
}
$("loginBtn").onclick = () => enter("login");
$("registerBtn").onclick = () => enter("register");
$("langBtn").textContent = otherLang();
$("langBtn").onclick = switchLang;
$("password").onkeydown = (e) => { if (e.key === "Enter") void enter("login"); };
$("logoutBtn").onclick = async () => { await pushLogout(); api.logout(); setAccount(null); $("loginMsg").textContent = ""; setScreen("login"); };

export function showPassword() {
  setScreen("password");
  const forced = !!account?.mustChange;
  show("pwNote", forced);
  show("pwCancel", !forced);
  for (const id of ["pwOld", "pwNew", "pwNew2"]) $<HTMLInputElement>(id).value = "";
  $("pwMsg").textContent = "";
}
$("pwBtn").onclick = showPassword;
$("pwCancel").onclick = () => void showLobby();
$("pwSave").onclick = async () => {
  const old = $<HTMLInputElement>("pwOld").value, pw = $<HTMLInputElement>("pwNew").value;
  if (pw !== $<HTMLInputElement>("pwNew2").value) { $("pwMsg").textContent = t("pwMismatch"); return; }
  try {
    setAccount(await api.changePassword(old, pw));
    await showLobby(t("pwChanged"));
  } catch (e) { $("pwMsg").textContent = errText(e); }
};

$("createBtn").onclick = async () => {
  try { const w = await api.createWorld($<HTMLInputElement>("newName").value); play(w.code); }
  catch (e) { $("msg").textContent = errText(e); }
};
$("joinBtn").onclick = () => play($<HTMLInputElement>("joinCode").value);

// ---- Installing as an app (PWA): Android/Chrome offer it through "beforeinstallprompt" ----
interface InstallPrompt extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }
let installPrompt: InstallPrompt | null = null;
const showInstall = (on: boolean) => document.querySelectorAll(".installBtn").forEach((b) => b.classList.toggle("hidden", !on));
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault(); // show our own button instead of the browser's banner
  installPrompt = e as InstallPrompt;
  showInstall(true);
});
window.addEventListener("appinstalled", () => { installPrompt = null; showInstall(false); });
document.querySelectorAll<HTMLButtonElement>(".installBtn").forEach((b) => (b.onclick = async () => {
  if (!installPrompt) return;
  await installPrompt.prompt();
  await installPrompt.userChoice;
  installPrompt = null;
  showInstall(false);
}));
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});

$<HTMLInputElement>("name").value = localStorage.getItem("name") ?? "";
applyCalm();

(window as unknown as { __started: boolean }).__started = true;
if (!$("boot").classList.contains("err")) show("boot", false);
if (api.hasToken()) void showLobby(); else setScreen("login");
