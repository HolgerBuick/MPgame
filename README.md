# MPgame

Small private 2D multiplayer worlds (2–8 players each), playable in a phone or PC browser.

## Run it

```bash
npm install
npm run dev:server     # game server on :3000
npm run dev:client     # client on http://localhost:5173 (proxies to :3000)
```

Or one process: `npm run build && npm start`, then open http://localhost:3000.

Tests: `npm test` (rules, fishing, orders, animals, recipes, weather, levels, rewards, path-finding, sounds, time of day, tile pictures; `node:test` + `tsx`,
in `tests/`). `npm run typecheck` checks all three packages.

Open two browser tabs, log in with different names, create a world in one, and join with its code in the other.
Controls (touch or mouse): tap a spot to walk there (the server walks the figure along a path, so network delay
cannot make it overshoot), press on the figure and drag to steer,
drag the landscape to look around (📍 recenters), pinch with two fingers (or mouse wheel) to zoom, out to the whole island. Tap a tile: trees, rocks and ripe crops are done at once, for anything
else a bar shows what can be done there; the figure walks into reach first. Keyboard: WASD / arrows. UI is German or English, by browser language.

## Gameplay (the island)

Everything is done by tapping, there is no tool to pick:

- **Gather:** tap a tree (2 wood + 1 sapling), a rock (2 stone) or a ripe crop (it sparkles). The figure walks there and does it.
- **Tile menu:** tap any other tile and the figure walks there; an action bar at the bottom shows what can be done on that
  tile, with its cost and what it gives (grass: make a field, plant a tree, build; field: sow wheat/carrots/pumpkin).
  Things you can't afford are greyed out and say what is missing.
- **Farming:** wheat 4 min → 4 wheat, carrots 8 min → 3 carrots, pumpkin 15 min → 2 pumpkins; harvesting always gives a
  seed back. Crops show 4 growth stages (seed, sprout, young plant, almost ripe) plus a progress bar.
  Saplings grow into trees in 5 min. For tests the server takes `GROW_SCALE` (e.g. 0.1 = ten times faster).
- **Market 🏪:** a stall in the middle of the home island; selling, buying and the workshop only work standing next to
  it (tap it: the figure walks there and the market opens). Old saves get a stall near the start.
- **Backpack 🎒 and storehouses 🏚:** the backpack holds 50 things (`BAG_SIZE`; coins and vehicles take no room; 🗑 throws things away);
  sitting in a plane adds 150, driving a tractor with the trailer hitched 100. A storehouse (12 wood + 6 stone) keeps up to
  500; only its builder can open it, and only an empty one can be taken down. So goods have to be carried: walk, drive, or fly.
- **Vehicles 🚜🛞✈️:** tractor, trailer (120 coins or 8 wood + 4 iron) and plane stand somewhere in the world
  (`parked` in the save: "userId/kind" → position and load). Get on / take off walks there first; getting off or
  landing leaves the vehicle where it is, with whatever no longer fits in the backpack loaded in it (`park`), and the
  figure steps beside it. Getting back in brings the load along. A parked vehicle can be loaded/unloaded by hand
  (`cargo` message), and one standing within 3 tiles of a storehouse can be emptied straight into it (`store` with
  `from`). Leaving the game gets you out (a plane lands on the nearest ground). Old saves: an owned tractor is driven,
  an owned plane is placed next to the player.
- **Vehicles and loads, without menus:** tapping my vehicle shows buttons in the action bar (get on / take off /
  hitch, 📥 load everything from the backpack, 📤 unload as much as fits); each walks there first (`goNear`, route
  `then`). When the backpack is full, gathered things spill into my plane or trailer if it stands within 8 tiles
  (`spill`, `moved` message → "+2 🪨 → ✈️"). Tapping my storehouse: 📥 store everything (backpack + my loaded vehicles
  within 3 tiles, `storeAll`) or open it to take things out. Bottom bar: 🎒 Backpack (also lists where my vehicles
  stand) · 🏪 Market · 🏚 Store. The top button is the vehicle action of the moment (get off / land / take off).
- **Building:** fence, gate, stone path, wooden floor, scarecrow cost materials directly; tapping something built offers
  "take down" (materials back). Only the builder can change what they built (`builtBy` in the save).
- **Gate:** tap a fence piece → "Gate". Only its builder can walk through it, so fence + gate make a private garden.
- **Repeat mode:** a chosen action stays active; every further tap does it on that tile. The server keeps a queue per
  player and works through it (tap a waiting tile again to take it back; steering by hand clears the queue). In repeat mode a one-finger swipe marks
  every tile it crosses (the camera holds still meanwhile); two fingers pan and zoom.
- **Iron:** rust-brown rocks are iron ore (1 iron + 1 stone each); worlds have at least 8, old saves get some added.
- **Tractor 🚜:** built in the market's workshop from 10 wood + 5 iron (`CRAFTS`), or bought for 150 coins (sells for 75).
  One per player. It drives faster (`TRACTOR_SPEED`) and sows/harvests every matching field in the 3×3 around the
  figure with one tap (`AREA_ACTIONS`). While driving it harvests ripe crops around it, and does the chosen
  repeat-mode action on the way (sowing in the 3×3, `DRIVE_UNDER` actions like tilling on the tile under it).
- **Ramming 💥:** a tractor pushed against someone else's fence (3 hits), gate (4) or scarecrow (2) damages it, also
  by tapping it → "Ram" (`RAM_HP`, one hit per 0.7 s). Damage heals one hit a minute. The owner is told at once, or
  when they come back (`notices` in the save). Stone walls (3 stone + 1 iron) can't be rammed.
- **Islands and bridges 🌉:** the map is 128×96: the home island (the whole map of older worlds, moved to y 16–79),
  a rocky island in the north-east (lots of iron, the only gold ore) and a forest island in the south-east.
  Bridges (2 wood + 1 stone) are built on water next to land or another bridge; anybody may cross them.
- **Plane ✈️:** workshop, 20 wood + 20 iron + 10 gold (or 1500 coins). "Take off" (top bar): fly anywhere at
  `PLANE_SPEED` over water and everything, no work while flying. A tapped target is flown to and the plane lands by
  itself – on the spot, or on the nearest free tile within 6 (tap your storehouse or the market to land beside it and
  open it); over open water it stays up. Drawn from above (`planeTexture`), turned to its heading, climbing after
  take-off and sinking before landing; engine hum (also for the tractor, pitched high enough for phone speakers),
  take-off and landing sounds.
- **Rockets 🚀 / anti-aircraft:** rockets cost 20 coins; tapping another player's plane within `ROCKET_RANGE` (10)
  fires one (`ROCKET_HIT` 75 %). An anti-aircraft gun (10 stone + 5 iron) fires every 4 s at the nearest other
  player's plane within 6 tiles (50 %). After `PLANE_HP` (3) hits the plane is lost: the pilot lands on the nearest
  free tile and the cargo that no longer fits falls out. Damage heals one hit a minute.
- **Figure:** a farmer with a straw hat, drawn in code (`client/src/figure.ts`): front, back and both sides with
  4 walking frames each; shirt, trousers, skin and hair colours come from the player id, so everyone looks different.
- **Sound 🔊:** made with the Web Audio API in `client/src/sfx.ts` (no files); can be switched off in ☰. Which event
  gets which sound is decided in one place, `client/src/soundRules.ts` (tiles, crops, backpack changes, things moved
  by the server's `moved` message — loading, unloading, storing, throwing away — and getting in/out of vehicles).
- **Fishing 🎣:** a rod (market 25 coins, or 3 wood in the workshop) adds "Fish" to water tiles. The server rolls the
  catch (`FISHING` in shared: mostly 🐟, sometimes 🐠, rarely an old purse, else nothing); a water tile fished lately
  stays quiet for `FISH_REST_MS`. Everyone nearby sees the line, the rings on the water and what came out.
- **Market orders 📜:** three orders per world (`makeOrder`, saved with the world), shown at the top of the market.
  Whoever delivers first gets the reward (about twice the selling price); a new order takes its place and everybody
  is told who delivered.
- **Animals 🐔🐑🐄:** bought at the market (`ANIMALS` in shared: price, product, how often, what they eat). A new
  animal follows its owner; "stay here" makes it graze within `ANIMAL_ROAM` tiles of that spot (fences keep it in).
  Fed with wheat it gives eggs, wool or milk after a while; collecting feeds it again if there is wheat in the
  backpack. Tapping an animal pets it (hearts and a sound) and, if it's mine, opens its bar; a badge shows when it is
  hungry or ready. Animals are saved with the world and move on the server (`stepAnimals`); others can't use them.
  Drawn in code in `client/src/animals.ts`.
- **Kitchen 🍳:** a building (`BUILDS.kitchen`); tapping my own kitchen shows the recipes (`RECIPES`): bread, fish
  soup, cheese and pumpkin pie, each worth clearly more than its ingredients. Smoke rises when someone cooks.
- **Weather 🌧:** `isRaining(now)` in shared, the same for everyone without any messages: 5-minute slots, about a
  quarter of them rainy. Rain darkens the light, draws streaks and ripples, and fish bite more often.
- **Levels ⭐:** experience comes from what you do (`XP` table and `levelOf` in shared; storing things gives none). The
  level shows next to the name and in the top bar; ☰ shows the progress to the next one.
- **Rewards 🎁:** every goal (`GOALS` in shared, texts in `i18n.ts` in the same order) has a reward: the goal
  banner turns green when it is done, a tap collects it. Every level brings coins (every 5th also gold,
  `levelReward`). A daily gift waits once a day (`DAILY_GIFTS`, bigger for every day in a row, the 7th brings gold).
  Gathering now and then brings a ✨ lucky find (`rollLucky`). The server sends `reward` / `daily`; the client shows a
  celebration card with confetti. Things that don't fit in the backpack come as coins.
- **Feel:** what you get flies from the figure into the top bar, whose numbers count up; experience shows as a thin
  bar under the top bar and "+3 ✨"; gathering quickly one thing after another makes a combo (sounds rise in pitch);
  ripe crops twinkle. „✨ Ready“ (top left) counts ripe crops and full animals nearby and collects the nearest on a tap.
- **Clarity:** the market has tabs (sell with orders · buy · animals · vehicles), the help in ☰ folds out by topic,
  and up to three short messages stack above the bottom bar.
- **Sell everything 💰:** one button in the market sells all produce and food at once.
- **Map 🗺 and emotes:** the "Karte" button shows the whole world (`client/src/minimap.ts`) with players, markets,
  my storehouses and vehicles; tap to walk or fly there. 😊 (top right) shows a speech bubble over the figure for
  everyone (`EMOTES`, rate-limited by the server).
- **Landscape:** `client/src/tiles.ts` draws a texture atlas in code: grass variants with flowers, sand with a grassy
  fringe, water with shallow edges and foam where it meets land, fences and walls that join their neighbours, and
  objects with shadows on a second layer. The frame for each tile depends on its neighbours (`groundFrame`,
  `objectFrame`).
- **Atmosphere:** `client/src/ambient.ts` — a 24-minute day the same for everyone (`daytime.ts`), golden dusk and a
  blue night (about a quarter of the time) with a lantern glow around every figure, drifting cloud shadows, glints on
  the water, butterflies by day, fireflies at night and gulls over the sea.
- Step-by-step goals at the top lead new players through all of this. ☰ has the invite code, help and "leave".

All content is data in `shared/src/index.ts` (`ITEMS` with prices, `CROPS`, `BUILDS`, `ANIMALS`, `RECIPES`, and `actionsAt` = the rules,
used by both server and client). Tile graphics: `client/src/tiles.ts`. Texts and goals: `client/src/i18n.ts`.
Old saves are converted on load (`server/src/manager.ts`, `migrate`).

## Accounts and admin

Players register with a name and a password (at least 4 characters). On first start the server creates the
account **admin** with password **admin**; the first login with it must choose a new password before anything else.
Admins get a "🛠 Admin" button in the lobby: list and delete worlds (one or all), enter any world, list players,
set a player's password, make/remove admins, delete players (their worlds stay). After 10 wrong logins from one
address, logging in is blocked there for 10 minutes.

## Install as an app

The game is a Progressive Web App (`client/public/manifest.webmanifest`, `sw.js`, icons). Over HTTPS, Android/Chrome
shows an "Install as app" button on the login and lobby screens (or use the browser menu → "Install app" /
"Add to Home screen"). It then starts full screen from its own icon, without the browser bar. The service worker
caches nothing, so updates appear at once; it only shows a "no connection" page when offline.

## Layout

| Folder | What it is |
|---|---|
| `shared/` | Constants, tile table, network message types (used by both sides) |
| `server/` | Node + `ws`. `manager.ts` starts/stops worlds, `world.ts` is the authoritative simulation, `store.ts` persists worlds |
| `client/` | Phaser 3 + Vite, TypeScript |

## Design

- **One world = one small simulation**, capped at `MAX_PLAYERS_PER_WORLD`. A world only runs in memory while players are in it; when empty it is saved and unloaded.
- **Server authoritative:** clients send inputs; the server moves players, checks collisions and reach, and rejects bad edits.
- **Area of interest:** each client is only sent players within `INTEREST_RADIUS`.
- Worlds are saved as JSON files under `data/worlds/` (`DATA_DIR` to change).

## Known placeholders (to replace next)

- **Accounts** are name + password (scrypt hash) in `users.json` next to the worlds folder (`server/src/users.ts`), with an HMAC login token (`server/src/auth.ts`). No e-mail yet. Set `AUTH_SECRET` in production.
- **Storage:** `FileWorldStore` implements `WorldStore`; swap for PostgreSQL/Firestore/object storage to run more than one server.
- **Scaling out:** with one server process, worlds live in that process. For many servers, add a router that assigns each world to one server (the world manager is the seam).
- **Protocol** is JSON; move to a binary format when bandwidth matters.
- Client does no prediction, only smoothing, so movement has a little latency.
- Little rate limiting yet (emotes only).

## Try it from a phone with GitHub Codespaces

1. Open the repo on github.com, tap **Code → Codespaces → Create codespace on branch** (pick the working branch).
2. Wait until it has started. `.devcontainer/` installs everything and starts the server on port 3000.
3. Open the **Ports** tab, and open the forwarded address of port 3000 in a browser. That is the game.
4. To let friends join, set the port's visibility to **Public** in the Ports tab, and share the address.

Stop the codespace when done to save your free hours. Server log: `/tmp/mpgame-server.log`.
Restart the server manually with `bash .devcontainer/start.sh`.

## Deploy on your own server (VPS with Docker)

1. Rent a small Linux VPS (Ubuntu 24.04). Point a DNS **A record** of your (sub)domain to its IP address.
2. On the server: `curl -fsSL https://get.docker.com | sh`
3. `git clone https://github.com/HolgerBuick/MPgame && cd MPgame && git checkout <branch>`
4. `cp .env.example .env`, then edit it: set `DOMAIN` and `AUTH_SECRET` (`openssl rand -hex 32`).
5. `docker compose up -d --build`. Caddy gets the HTTPS certificate automatically; open `https://<DOMAIN>`.

Update later: `git pull && docker compose up -d --build`. Worlds live in the `worlds` Docker volume.
Back up: `docker run --rm -v mpgame_worlds:/d -v $PWD:/b alpine tar czf /b/worlds.tgz -C /d .`
Open only ports 22, 80 and 443 in the VPS firewall.

## Automatic updates on the server

One-time, on the server: `cd /opt/MPgame && git pull && bash deploy/install-autoupdate.sh`.
From then on the server checks every 5 minutes for new commits on its branch and rebuilds only if something changed
(`deploy/update.sh`, log: `/var/log/mpgame-update.log`). If a build fails, the running version stays up.
Run an update immediately with `bash deploy/update.sh`. Disable with `crontab -r`.
