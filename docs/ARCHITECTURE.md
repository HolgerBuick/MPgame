# Architecture

How "Die Insel" is built, and recipes for the most common changes. Gameplay, feature by feature:
[GAMEPLAY.md](GAMEPLAY.md). Running the server: [OPERATIONS.md](OPERATIONS.md).

## The three packages (npm workspaces, TypeScript everywhere)

```
shared/  rules, content tables and the network protocol — used by server AND client (one source of truth)
server/  Node + ws: accounts, worlds, the authoritative simulation, saving, backups
client/  Phaser 3 + Vite: drawing, input, sound, menus (plain DOM around the game canvas)
tests/   unit tests (*.test.ts, `npm test`) and end-to-end tests (e2e/, `npm run test:e2e`)
docs/    this documentation
deploy/  scripts for the live server (auto-update)
```

### shared/src (imported everywhere as `@mpgame/shared`; `index.ts` re-exports all files)

| File | What is in it |
|---|---|
| `world.ts` | map size, tile ids (`TILE`, `TILES`), `isSolid`, reach |
| `items.ts` | `ITEMS` (icon, kind, prices), crafting, carrying (`BAG_SIZE`, `fits`, `loadOf`), vehicles, ramming, start items |
| `farming.ts` | `CROPS`, `BUILDS`, and `actionsAt` — **the rules**: what can be done on a tile, its cost and yield |
| `animals.ts` | `ANIMALS` (price, product, feed, timing), `RECIPES` for the kitchen |
| `progress.ts` | weather (`isRaining`), experience (`XP`, `levelOf`), rewards (`GOALS`, `DAILY_GIFTS`, `rollLucky`, `levelReward`) |
| `market.ts` | fishing (`FISHING`, `rollCatch`), market orders (`makeOrder`), `EMOTES` |
| `path.ts` | path-finding on the tile grid (`findPath`, `planRoute`) |
| `protocol.ts` | `ClientMsg` (client → server) and `ServerMsg` (server → client), `PlayerState`, `FailReason` |

Everything random that must agree between server and client is either decided by the server and sent, or a pure
function of the clock (`isRaining`, the time of day in `client/src/daytime.ts`).

### server/src

| File | What is in it |
|---|---|
| `index.ts` | HTTP (JSON API: login, worlds, admin), static client files, WebSocket upgrade |
| `auth.ts`, `users.ts` | signed login tokens; accounts (scrypt hashes) in `users.json` |
| `manager.ts` | all worlds: create, start when someone joins, save every 30 s, unload when empty; `migrate` for old saves |
| `world.ts` | **one running world**: players, routes, actions, vehicles, animals, cooking, rewards — 20 ticks/s |
| `worldgen.ts` | generating a new island (seeded) |
| `store.ts` | `SavedWorld` (the save format, `SAVE_VERSION`) and the file store |
| `backup.ts` | copies of all saves at start and daily |

The server is **authoritative**: clients only say what they want (`goto`, `act` via the queue, `sell`, `cook`, …);
the server checks reach, costs and room, changes the world and tells everyone what changed. A client can't cheat by
sending a different message.

### client/src

| File | What is in it |
|---|---|
| `main.ts` | the page around the game: login/lobby, top bar, goal banner, action bar, sheets (backpack, market, storehouse, map, menu), rewards and celebration cards, toasts |
| `game.ts` | the Phaser scene: tilemaps, figures, vehicles, animals, input (tap, drag, pinch, swipe), camera, effects; `startGame` returns a `GameHandle` (what `main.ts` may ask/tell the game) and takes `Callbacks` (what the game tells `main.ts`) |
| `tiles.ts`, `figure.ts`, `animals.ts` | all pictures, drawn in code (no image files) |
| `ambient.ts`, `daytime.ts` | day/night, rain, clouds, butterflies, fireflies, gulls |
| `minimap.ts` | the "Karte" sheet |
| `sfx.ts`, `soundRules.ts` | sounds (Web Audio, no files) and which event gets which sound |
| `i18n.ts` | every text in German and English, the goal texts, the help |
| `api.ts` | the JSON API calls |

## A message, start to end (example: cooking)

1. The player taps their kitchen → `game.ts` selects it → `main.ts` shows recipe buttons (`renderPlaceButtons`).
2. Tap "Käse" → `game.cook(i, "cheese")` → `ClientMsg { t: "cook", i, recipe }` over the WebSocket.
3. `world.ts` `handle` → `cook()`: own kitchen? in reach (else walk there with `goNear` and try again)? ingredients?
   room? → take/give items, count stats → `sendInv` (+ maybe a `reward`) and `broadcast({ t: "cooked" })`.
4. Client: `inv` → backpack, flying icons, top bar; `cooked` → smoke and sound near the kitchen.

## Recipes: how to add …

**An item** — `shared/src/items.ts`: add the id to `ItemId` and an entry to `ITEMS` (icon, kind, prices); names in
`client/src/i18n.ts` (`ITEM_NAMES`, both languages). It then shows in the backpack and, with a price, in the market.

**A crop** — `CROPS` in `shared/src/farming.ts` (seed item, grow time, yield) and its seed item; the sowing action
comes from `actionsAt`. Drawing the growing stages: `drawStage` / `drawCrops` in `client/src/game.ts`.

**A building** — a tile in `TILES`/`TILE` (`shared/src/world.ts`), an entry in `BUILDS` (cost, where it may stand);
its picture in `client/src/tiles.ts` (a frame in `F`, drawn in `drawWhole`), its name in `i18n.ts` (`TILE_NAMES`,
`ACTION_NAMES` for `build:<id>`). If it needs a frame index above the current ones, `FRAME_COUNT` follows automatically.

**An animal** — `AnimalKind` and `ANIMALS` in `shared/src/animals.ts` (its product must be an item); the picture in
`client/src/animals.ts`, a sound in `sfx.ts`, the name in `i18n.ts` (`ANIMAL_NAMES`).

**A recipe** — `RecipeId` and `RECIPES` in `shared/src/animals.ts`, the dish as a `food` item. The kitchen shows it.

**A goal** — `GOALS` in `shared/src/progress.ts` (the stats key that marks it done, and the reward) **and** the text
at the same position in `GOALS` in `client/src/i18n.ts` (both languages). A unit test checks both lists match.
Stats keys are counted on the server with `this.add(c, "<key>")`.

**A message** — add it to `ClientMsg` or `ServerMsg` in `shared/src/protocol.ts`; handle a client message in
`World.handle` (`server/src/world.ts`), a server message in `onMessage` (`client/src/game.ts`) and, if the page
must react, pass it on through a `Callbacks` entry to `main.ts`. TypeScript points out every place that is missing.

**A text** — `client/src/i18n.ts`: the key in `en` and in `de` (the German dictionary is typed from the English one,
so a missing key is a type error).

**A change to the save format** — see "Save format" in [OPERATIONS.md](OPERATIONS.md).

## Tests

- `tests/rules.test.ts` — the shared rules and tables (prices make sense, rewards grow, path-finding, …)
- `tests/client.test.ts` — client logic without a browser (sounds, time of day, tile pictures, goal texts)
- `tests/server.test.ts` — server parts without a running server (backups)
- `tests/e2e/*.mjs` — scenarios against a real server on port 3080 with a fresh data folder: protocol clients
  (`farm`, `fun`, `easy`, `veh`, `plane`) and a phone-sized browser (`ui`, `ui2`, `dop`; screenshots in
  `tests/e2e/out/`). They prepare worlds by editing the save file while the server is stopped (`editSave`).
  Browser test hooks in the client: `window.__toScreen`, `__me`, `__animals`, `__sfx`, `__dayTime`, `__rain`.

## Design

- **One world = one small simulation**, capped at `MAX_PLAYERS_PER_WORLD`. A world only runs in memory while players are in it; when empty it is saved and unloaded.
- **Server authoritative:** clients send inputs; the server moves players, checks collisions and reach, and rejects bad edits.
- **Area of interest:** each client is only sent players within `INTEREST_RADIUS`.
- Worlds are saved as JSON files under `data/worlds/` (`DATA_DIR` to change).

## Known limits (what to change when the game grows)

- **Accounts** are name + password (scrypt hash) in `users.json` next to the worlds folder (`server/src/users.ts`), with an HMAC login token (`server/src/auth.ts`). No e-mail yet. Set `AUTH_SECRET` in production.
- **Storage:** `FileWorldStore` implements `WorldStore`; swap for PostgreSQL/Firestore/object storage to run more than one server.
- **Scaling out:** with one server process, worlds live in that process. For many servers, add a router that assigns each world to one server (the world manager is the seam).
- **Protocol** is JSON; move to a binary format when bandwidth matters.
- Client does no prediction, only smoothing, so movement has a little latency.
- Little rate limiting yet (emotes only).
