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
| `together.ts` | gifts (`GIFT_REACH`, `giftable`), the world project (`PROJECT_STAGES`, `projectMissing`), ticker kinds |
| `board.ts` | the island board: what may be offered, lot size, price |
| `pets.ts` | companions: ids, prices, what is saved (pictures in `client/src/pets.ts`) |
| `visitor.ts` | the visiting boat: wish and wares of a day (pure functions), prices of the rare decorations |
| `daily.ts` | what changes with the date: daily tasks, wanted goods (`sellPrice`), events (`eventAt`), the album, endless goals |
| `badges.ts` | badges (`BADGES`, `badgeTier`, `TIER_REWARD`) and this week's counters for the leaderboard (`countWeek`, `weekValue`, `RankRow`) |
| `seasons.ts` | the clock of the world: time of day (`dayTime`, `darkness`, `isNight`), the season of the week (`seasonAt`, `SEASON_CROP`), prize crops and the night fish |
| `path.ts` | path-finding on the tile grid (`findPath`, `planRoute`) |
| `movement.ts` | moving: collision box (`blockedAt`), straight lines (`clearLine`, `smoothPath`), steering with speeding up and braking (`steer`), speed along a route (`routeSpeed`) – run by the server and, for prediction, by the client |
| `protocol.ts` | `ClientMsg` (client → server) and `ServerMsg` (server → client), `PlayerState`, `FailReason` |

Everything random that must agree between server and client is either decided by the server and sent, or a pure
function of the clock (`isRaining`, `eventAt`, `dayTime`, `seasonAt`).

### server/src

| File | What is in it |
|---|---|
| `index.ts` | HTTP (JSON API: login, worlds, admin), static client files, WebSocket upgrade |
| `auth.ts`, `users.ts` | signed login tokens; accounts (scrypt hashes) in `users.json` |
| `numbers.ts` | anonymous sums for the admin area (`/api/admin/numbers`): active players, goals/levels reached, where islands stop |
| `limit.ts` | against floods: messages per connection (token bucket), failed logins and new accounts per address |
| `reports.ts` | ideas/problems from players and browser errors (`/api/feedback`, `/api/report`) in `reports.json`, for admins |
| `push.ts` | reminders on the phone (Web Push): devices that switched them on, in `push.json` with the server's key pair; every 15 min `whatToTell` (ripe crops, animals, daily gift) for players away, at most one a day in their daytime (`pushDue`) |
| `manager.ts` | all worlds: create, start when someone joins, save every 30 s, unload when empty; `migrate` for old saves |
| `world.ts` | **one running world**, its core: players joining/leaving, the message switch (`handle`), inventory and room (`roomParts`, `cap`), routes and the action queue, the tick (20/s), sending |
| `features/rewards.ts` | `grant`, lucky finds, goal rewards, the daily gift |
| `features/market.ts` | selling/buying, market orders, fishing, the workshop |
| `features/farm.ts` | animals (buy, feed, collect, roam) and the kitchen |
| `features/storage.ts` | throwing away and taking back, the list of things taken down (undo) |
| `features/vehicles.ts` | tractor, trailer, plane: parking, getting in/out, driving, ramming, healing |
| `features/combat.ts` | rockets and anti-aircraft guns |
| `features/together.ts` | gifts, `contribute` to the world projects (lighthouse → windmill → harbor: site, stages, rewards, `built`), `news` for the ticker, weekly `ranks` |
| `features/board.ts` | the island board: offering, buying, taking back, telling an absent seller |
| `features/pets.ts` | companions: buying, taking along, sending home |
| `features/visitor.ts` | the visiting boat: today's wish, the keepsake for all helpers, rare decorations for sale |
| `features/beach.ts` | things washing up on the beach (`washUp`), picking them up, the treasure map and digging the chest |
| `features/daily.ts` | daily tasks (picked on a new day, counted in `World.add`), the album (in `World.give`) |
| `util.ts` | small helpers used by several of the above |
| `worldgen.ts` | generating a new island (seeded) |
| `store.ts` | `SavedWorld` (the save format, `SAVE_VERSION`) and the file store |
| `backup.ts` | copies of all saves at start and daily |

The server is **authoritative**: clients only say what they want (`goto`, `act` via the queue, `sell`, `cook`, …);
the server checks reach, costs and room, changes the world and tells everyone what changed. A client can't cheat by
sending a different message.

A feature file holds plain functions that take the world first (`cook(w, c, i, recipe)`); `World.handle` calls them.
That is why the `World` members they use are not `private`. A new feature gets its own file in `features/`.

### client/src

Other files read the state in `ui/state.ts` directly (ES modules see the current value) but change it only through
its setters (`setInv(items)`), because an imported variable can't be assigned to.

| File | What is in it |
|---|---|
| `main.ts` | the page around the game: screens (login, lobby, game), joining/leaving a world, handling the server's messages, install button |
| `ui/state.ts` | the page's shared state (game, inventory, stats, open sheet …) as `export let` + setters |
| `ui/hud.ts` | top bar (count-up numbers, XP bar, flying loot), vehicle button, notices, emotes, day/rain messages |
| `ui/rewards.ts` | celebration cards (level, goal, daily gift), confetti, goal banner, "✨ Ready" button |
| `ui/actions.ts` | the action bar for the tapped tile/vehicle/animal/kitchen and repeat mode |
| `ui/sheets.ts` | bottom sheets: my things (with the room bar), market (tabs), map, menu |
| `ui/admin.ts` | the admin area (worlds, players, reports) |
| `ui/comfort.ts` | bigger text, sending ideas/problems, reporting browser errors, loading tips for the next start |
| `ui/ticker.ts` | the world ticker line under the top bar (others' news, one after another) |
| `ui/today.ts` | the „📅“ line (daily tasks, the event of the hour) and the album in the menu |
| `ui/dom.ts`, `ui/format.ts` | DOM helpers and toasts; writing amounts, times and dates |
| `game.ts` | the Phaser scene: tilemaps, figures, vehicles, animals, input (tap, drag, pinch, swipe), camera, effects; `startGame` returns a `GameHandle` (what `main.ts` may ask/tell the game) and takes `Callbacks` (what the game tells `main.ts`) |
| `landmarks.ts` | the world projects drawn over their site tile, stage by stage (scaffolds, the lighthouse, the windmill with turning sails, the harbor's pier, crane and boat) and their night lights |
| `tiles.ts`, `figure.ts`, `animals.ts` | all pictures, drawn in code (no image files) |
| `ambient.ts`, `daytime.ts` | day/night, rain or snow, clouds, butterflies, fireflies, falling leaves, gulls; `currentSeason` |
| `minimap.ts` | the "Karte" sheet (with ripe fields and hungry/ready animals) |
| `sfx.ts`, `soundRules.ts` | sounds (Web Audio, no files) and which event gets which sound |
| `music.ts` | background music and island sounds, made in code |
| `motion.ts` | the "less motion" setting |
| `i18n.ts` | every text in German and English, the goal texts, the help |
| `api.ts` | the JSON API calls |

## A message, start to end (example: cooking)

1. The player taps their kitchen → `game.ts` selects it → `ui/actions.ts` shows recipe buttons (`renderPlaceButtons`).
2. Tap "Käse" → `game.cook(i, "cheese")` → `ClientMsg { t: "cook", i, recipe }` over the WebSocket.
3. `world.ts` `handle` → `cook()` in `features/farm.ts`: own kitchen? in reach (else walk there with `goNear` and
   try again)? ingredients? room? → take/give items, count stats → `sendInv` (+ maybe a `reward`) and `broadcast({ t: "cooked" })`.
4. Client: `inv` → backpack, flying icons, top bar; `cooked` → smoke and sound near the kitchen.

## Recipes: how to add …

**An item** — `shared/src/items.ts`: add the id to `ItemId` and an entry to `ITEMS` (icon, kind, prices); names in
`client/src/i18n.ts` (`ITEM_NAMES`, both languages). It then shows in the backpack and, with a price, in the market.

**A crop** — `CROPS` in `shared/src/farming.ts` (seed item, grow time, yield) and its seed item; the sowing action
comes from `actionsAt`. Drawing the growing stages: `drawStage` / `drawCrops` in `client/src/game.ts`.

**A building** — a tile in `TILES`/`TILE` (`shared/src/world.ts`), an entry in `BUILDS` (cost, where it may stand);
its picture in `client/src/tiles.ts` (a frame in `F`, drawn in `drawWhole`), its name in `i18n.ts` (`TILE_NAMES`,
`ACTION_NAMES` for `build:<id>`) and what it is for (`TILE_INFO`, shown when a finger is held on it). If it needs a frame index above the current ones, `FRAME_COUNT` follows automatically.

**An animal** — `AnimalKind` and `ANIMALS` in `shared/src/animals.ts` (its product must be an item); the picture in
`client/src/animals.ts`, a sound in `sfx.ts`, the name in `i18n.ts` (`ANIMAL_NAMES`).

**A recipe** — `RecipeId` and `RECIPES` in `shared/src/animals.ts`, the dish as a `food` item. The kitchen shows it.

**A goal** — `GOALS` in `shared/src/progress.ts` (the stats key that marks it done, and the reward) **and** the text
at the same position in `GOALS` in `client/src/i18n.ts` (both languages). A unit test checks both lists match.
Stats keys are counted on the server with `add(c, "<key>")` (`w.add` in a feature file).

**A message** — add it to `ClientMsg` or `ServerMsg` in `shared/src/protocol.ts`; handle a client message in
`World.handle` (`server/src/world.ts`; the work itself in a file in `server/src/features/`), a server message in
`onMessage` (`client/src/game.ts`) and, if the page must react, pass it on through a `Callbacks` entry to `main.ts`. TypeScript points out every place that is missing.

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
- **Movement on the client:** others are drawn `INTERP_MS` (100 ms) in the past, between the server's positions
  (`sampleAt` in `game.ts`, server time from `tick`). My own figure is predicted while I steer: the client runs the
  shared `steer` at once; inputs carry the client's clock (`ct`), the server echoes in `state.ct` which steering its
  position includes, and `reconcile` nudges the prediction toward it. Routes, landing and boarding are the server's
  (`state.auto`), then my figure is interpolated like the others.
- Little rate limiting yet (emotes only).
