// Something new every day: daily tasks, the collection album, and the events' effects.
// Functions of a running World (server/src/world.ts), split out by topic; `w` is the world.
import {
  ALBUM, TASKS, TASKS_BONUS, TASKS_PER_DAY, dayNumber, inAlbum, levelOf, pageKey, pickTasks, seenKey, taskKeys,
  type Inventory, type ItemId,
} from "@mpgame/shared";
import type { Conn, World } from "../world.js";
import { grant } from "./rewards.js";
import { news } from "./together.js";

/** A new day: today's tasks are picked for the player's level, yesterday's progress goes. */
export function ensureTasks(w: World, c: Conn) {
  const st = w.stats(c.user.id), today = dayNumber(Date.now());
  if (st.taskDay === today) return;
  const picked = pickTasks(today, levelOf(st).level);
  st.taskDay = today;
  for (let k = 0; k < TASKS_PER_DAY; k++) {
    const key = taskKeys(k);
    st[key.which] = picked[k] ?? -1;
    delete st[key.done];
    delete st[key.count];
  }
  delete st.tasksBonus;
}

/** Something was counted (a stats key, n times): it may move today's tasks on, and finish them. */
export function taskProgress(w: World, c: Conn, stat: string, n: number) {
  ensureTasks(w, c);
  const st = w.stats(c.user.id);
  for (let k = 0; k < TASKS_PER_DAY; k++) {
    const key = taskKeys(k), task = TASKS[st[key.which]];
    if (!task || task.stat !== stat || st[key.done]) continue;
    st[key.count] = Math.min(task.n, (st[key.count] ?? 0) + n);
    if (st[key.count] < task.n) continue;
    st[key.done] = 1;
    w.send(c.ws, { t: "reward", why: "task", task: st[key.which], gives: grant(w, c, task.reward) });
  }
  let all = true;
  for (let k = 0; k < TASKS_PER_DAY; k++) if (!st[taskKeys(k).done]) all = false;
  if (all && !st.tasksBonus) {
    st.tasksBonus = 1;
    w.send(c.ws, { t: "reward", why: "tasks", gives: grant(w, c, TASKS_BONUS) });
    news(w, c, "tasks");
  }
}

/** New things in the backpack get their place in the album; a full page brings its reward (each page once). */
export function albumSeen(w: World, c: Conn, items: Inventory) {
  const st = w.stats(c.user.id);
  let fresh = false;
  for (const k of Object.keys(items) as ItemId[]) {
    if (!inAlbum(k) || st[seenKey(k)] || !(items[k]! > 0)) continue;
    st[seenKey(k)] = 1;
    fresh = true;
  }
  if (!fresh) return;
  for (const p of ALBUM) {
    if (st[pageKey(p.id)] || !p.items.every((it) => st[seenKey(it)])) continue;
    st[pageKey(p.id)] = 1;
    w.send(c.ws, { t: "reward", why: "album", page: p.id, gives: grant(w, c, p.reward) });
    news(w, c, "page", p.id);
  }
}
