// The world ticker: a short line under the top bar about what the others just did ("Ben reached level 5"), so one
// notices them. Lines wait their turn; each stays a few seconds. My own deeds get a card or a toast instead.
import type { NewsKind, ProjectId } from "@mpgame/shared";
import { newsText } from "../i18n";
import { $ } from "./dom";

const SHOW_MS = 4500;
const queue: string[] = [];
let busy = false;
/** the lines shown lately (newest last), for tests and a look back */
const recent: string[] = [];
(window as unknown as { __ticker: string[] }).__ticker = recent;

export function tick(text: string) {
  if (queue.length >= 6) queue.shift(); // a burst of news: the oldest wait no longer
  queue.push(text);
  if (!busy) next();
}

function next() {
  const box = $("ticker"), text = queue.shift();
  if (!text) { busy = false; box.classList.remove("on"); return; }
  busy = true;
  recent.push(text);
  if (recent.length > 20) recent.shift();
  box.textContent = text;
  box.classList.remove("on");
  void box.offsetWidth; // restart the fade-in
  box.classList.add("on");
  setTimeout(next, SHOW_MS);
}

/** A news message from the server: shown unless it is about me (id "" = about everybody). */
export function news(me: string | undefined, n: { id: string; name: string; k: NewsKind; v?: string | number; p?: ProjectId }) {
  if (n.id && n.id === me) return;
  tick(newsText(n.k, n.name, n.v, n.p));
}
