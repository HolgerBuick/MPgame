// Companions (rules in shared/pets.ts): buy once, take along or send home.
// Functions of a running World (server/src/world.ts), split out by topic; `w` is the world.
import { PET_PRICES, petOf } from "@mpgame/shared";
import type { Conn, World } from "../world.js";
import { news } from "./together.js";

export function choosePet(w: World, c: Conn, v: unknown) {
  const code = Number(v), id = petOf(code);
  if (code !== 0 && !id) return;
  const st = w.stats(c.user.id);
  if (id && !st[`pet:${id}`]) {
    const price = PET_PRICES[id];
    if (w.count(c, "coins") < price) return w.fail(c, "cantAfford");
    w.take(c, { coins: price });
    st[`pet:${id}`] = 1;
    news(w, c, "pet", id);
  }
  st.pet = code;
  w.sendInv(c);
}
