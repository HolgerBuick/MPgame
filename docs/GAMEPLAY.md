# Gameplay and features

What the game does, feature by feature, and where in the code each part lives.
For how the code fits together and how to add things, see [ARCHITECTURE.md](ARCHITECTURE.md).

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
- **One place for all my things 🎒 ("Vorrat"):** everything a player has is in one inventory, usable and sellable
  wherever they are – nothing is carried, stored, loaded or unloaded. Only the room is limited:
  `roomOf` = 50 (`BAG_SIZE`) + 500 per own storehouse 🏚 (`STORE_SIZE`; 12 wood + 6 stone) + 100 with a trailer
  (`TRAILER_SIZE`) + 150 with a plane (`PLANE_CARGO`), wherever they stand. Coins, tools and vehicles take no room.
  The server sends the room with every `inv` (`room: { stores, trailer, plane, size }`, also to a storehouse's owner
  when it appears or goes); the 🎒 sheet shows a bar and what makes the room, lists only what the player has, and
  offers "🏪 To the market: sell n things (+coins)" (at the market: "Sell everything", `goodsToSell` in
  `client/src/ui/sheets.ts`). More room is announced in a toast; the 🎒 count in the top bar turns yellow at 90 %. A storehouse or vehicle whose room is in use can't be taken down or sold (`roomInUse`).
  🗑 throws things away at once, and the toast offers "↩ Undo" for `UNDO_MS` = 30 s (`undrop`). Save version 4 moved
  what lay in storehouses and vehicles (`stores`, `parked[*].cargo`) into the owners' inventories.
- **Moving (`shared/src/movement.ts`):** tapped routes are straightened (`smoothPath`: straight to the furthest point
  in sight); figures and vehicles speed up and brake (`steer`, `routeSpeed`): on foot nearly at once, a tractor rolls
  off and stops within half a tile, a plane rolls, flies curves and glides in. The client predicts its own figure
  while steering and draws others 100 ms in the past (see ARCHITECTURE, "Movement on the client").
- **Vehicles 🚜🛞✈️:** tractor, trailer (120 coins or 8 wood + 4 iron) and plane stand somewhere in the world
  (`parked` in the save: "userId/kind" → position and heading `h`). Get on / take off walks (drives) right up
  to the vehicle and gets in where it stands; getting off leaves it exactly there, pointing the way it went (`park`),
  and the figure climbs off to its left and walks a step (`getOff`; after a landing toward the tapped spot). The
  trailer is left right behind the tractor. Landing takes `LAND_MS` (`landing` in the player state: the plane comes
  down and rolls out) before the pilot gets out. Leaving the game gets you out (a plane lands on the nearest ground).
  Old saves: an owned tractor is driven, an owned plane is placed next to the player.
- **Vehicles without menus:** tapping my vehicle shows its button in the action bar (get on / take off / hitch);
  each walks there first (`goNear`, route `then`). A "full" refusal shows one toast (`fullHelp` in
  `client/src/ui/comfort.ts`, at most every 6 s) with the load, what helps (sell at the market, build a storehouse)
  and a "🏪 To the market" button (walks there and opens it, where "Sell everything" empties it in one tap). Tapping
  my storehouse shows "+500 room" and a button to my things. Bottom bar: 🎒 Things (also lists where my vehicles
  stand) · 🏪 Market · 🗺 Map. The top button is the vehicle action of the moment (get off / land / take off).
- **Taken down by mistake:** every "remove" is noted (`noteRemoved` in `server/src/features/storage.ts`: the tile, its
  owner, a beehive's honey, what it gave back); removals without a pause of `UNDO_MS` count as one row. The `removed`
  message shows one toast ("🔨 3 taken down: +3 🪵 · ↩ Undo"); `unremove` puts back, newest first, every piece whose
  spot is still as it was left and nobody stands on, as long as the materials are still in the backpack.
- **Whose is what:** a world keeps its members' names (`names` in the save, filled on joining, removed with the
  account); the welcome sends `owners` (name and look of every builder), so "not yours" names the builder even while
  they are away. With more than one builder on an island, built things get a thin edge in their builder's shirt colour
  around each group (`drawOwners`, redrawn with the crops, only on screen).
- **What is this?** A finger held still for `HOLD_MS` (550 ms) on the map shows a toast: the tile's name and use
  (`TILE_INFO` in `i18n.ts`), the crop on it and how long it needs, and whose it is (`infoAt` in `game.ts`); lifting the
  finger then is no tap.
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
  itself – on the spot, or on the nearest free tile within 6 (tap the market to land beside it and open it); over
  open water it stays up. Drawn from above (`planeTexture`, the tractor likewise with `tractorTexture`, both in the
  player's colour), turned to its heading and leaning into turns, climbing after take-off and sinking while landing; engine hum (also for the tractor, pitched high enough for phone speakers),
  take-off and landing sounds.
- **Rockets 🚀 / anti-aircraft:** rockets cost 20 coins; tapping another player's plane within `ROCKET_RANGE` (10)
  fires one (`ROCKET_HIT` 75 %). An anti-aircraft gun (10 stone + 5 iron) fires every 4 s at the nearest other
  player's plane within 6 tiles (50 %). After `PLANE_HP` (3) hits the plane is lost: the pilot lands on the nearest
  free tile, its room is gone, and what no longer fits is lost. Damage heals one hit a minute.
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
  is told who delivered. Orders the player can deliver now are listed first, with a green edge.
- **Animals 🐔🐑🐄🐖:** bought at the market (`ANIMALS` in shared: price, product, how often, what they eat). A new
  animal follows its owner; "stay here" makes it graze within `ANIMAL_ROAM` tiles of that spot (fences keep it in).
  Fed with wheat it gives eggs, wool or milk after a while; collecting feeds it again if the player has its food.
  The pig eats 2 carrots and digs up a truffle 🍄 (sells for 32) in 6 minutes – half that where it stands with
  `WOODS_TREES` (3) trees within `WOODS_REACH` (2) tiles (`treesNear`, `animalEveryMs`; counted when it is fed). Its
  bar says so ("🌳 near the woods: twice as fast"). Truffle + bread make truffle bread 🥖; both are on the album
  page "In the woods". Tapping an animal pets it (hearts and a sound) and, if it's mine, opens its bar; a badge shows when it is
  hungry or ready. Animals are saved with the world and move on the server (`stepAnimals`); others can't use them.
  Drawn in code in `client/src/animals.ts`.
- **Beach 🌊 and treasure 🧭:** while someone is on the island, something washes up now and then (`BEACH_EVERY_MS`,
  at most `BEACH_MAX` at once; `washUp` in `server/src/features/beach.ts`) on a free sand tile at the water: the tile
  `FLOTSAM` (driftwood, a shell, a bottle; it glints). One tap ("beach") picks it up and leaves sand; the server rolls
  what it was (`rollBeach`): wood, 🐚 shells, a rare 🪸 coral, seeds – or a 🍾 message in a bottle. That one sets
  `stats.treasureAt` (a tile index on open ground at least `TREASURE_MIN_DIST` away that the player can walk to) and
  shows a card with the direction; there is never a second map while one is waiting. Only the map's owner sees the
  red ✖ (on the island, on the map, and the 👇 arrow when close); tapping it ("dig", a player-only action checked in
  `World.act`) digs up the chest (`rollChest`: 120 coins, a gold nugget and one more thing), counts `treasure` and is
  news for the world. Album page "On the beach" (shell, coral), a daily task (pick up 2 finds).
- **Kitchen 🍳:** a building (`BUILDS.kitchen`); tapping my own kitchen shows the recipes (`RECIPES`): bread, fish
  soup, cheese, pumpkin pie, honey cake, sandwich, feast and truffle bread, each worth clearly more than its ingredients. Smoke rises when someone cooks.
- **Watering 🪣:** a growing field crop can be watered once (`thirsty`, action `water`, needs the `can` from the
  market or workshop): `watered` moves its planting time back by `WATER_SAVE` (a quarter) and marks it `wet` (drawn as
  damp soil). A tap on a growing field waters it when I carry a can. While it rains the server waters every growing
  crop every 5 s (`rainWaters` in `world.ts`).
- **Weather 🌧:** `isRaining(now)` in shared, the same for everyone without any messages: 5-minute slots, about a
  quarter of them rainy. Rain darkens the light, draws streaks and ripples, and fish bite more often.
- **Seasons 🌸☀️🍂❄️** (`shared/src/seasons.ts`, a pure function of the date like the weather): one a week, Monday to
  Sunday (German time), spring → summer → autumn → winter. The client picks meadow and tree colours when it draws the
  tiles (`setSeason` in `tiles.ts`: blossoms, autumn leaves, snow) and `ambient.ts` adds snow instead of rain, falling
  leaves in autumn and no butterflies in winter. 🌰 Season seeds (`sow:season`) grow into the season's plant
  (`SEASON_CROP`: strawberries, sunflowers, corn, winter cabbage); a plant keeps its kind after the season ends. The
  "Today" line shows the season and, tapped, the days left. Tests force a season with `window.__season`.
- **Night fish 🐡 and prize crops ✨:** at night (`isNight`) `rollCatch` first tries the rare night fish
  (`NIGHT_FISH_CHANCE`). Each harvest is a prize crop with `PRIZE_CHANCE` (2 more of the crop, a `reward` message with
  why "prize" and the tile, shown as stars bursting out of the field; `PRIZE_ODDS=1` in tests).
- **Levels ⭐:** experience comes from what you do (`XP` table and `levelOf` in shared; storing things gives none). The
  level shows next to the name and in the top bar; ☰ shows the progress to the next one.
- **Rewards 🎁:** every goal (`GOALS` in shared, texts in `i18n.ts` in the same order) has a reward: the goal
  banner turns green when it is done, a tap collects it. Every level brings coins (every 5th also gold,
  `levelReward`). A daily gift waits once a day (`DAILY_GIFTS`, bigger for every day in a row, the 7th brings gold;
  every missed day takes one step back, `nextStreak`).
  Gathering now and then brings a ✨ lucky find (`rollLucky`). The server sends `reward` / `daily`; the client shows a
  celebration card with confetti. Things that don't fit any more come as coins.
- **Feel:** what you get flies from the figure into the top bar, whose numbers count up; experience shows as a thin
  bar under the top bar and "+3 ✨"; gathering quickly one thing after another makes a combo (sounds rise in pitch);
  ripe crops twinkle. „✨ Ready“ (top left) counts ripe crops and full animals nearby and collects the nearest on a tap.
- **First minutes:** for the first 6 goals a bobbing 👇 points at the nearest place to do it (`setHint` /
  `hintTarget` in `game.ts`). A brand-new player (no experience yet) gets the daily gift only after collecting the
  first goal. Until someone has harvested once, what they sow is ripe in 30 s (`FIRST_CROP_MS`, `plantedAt`).
- **Welcome back:** after 30 minutes away (remembered per world in the browser) a card says how long, what is ripe and
  offers „✨ Harvest all“: the figure walks a round over every ripe crop within 40 tiles (`harvestAll`).
- **Reminders 🔔** (☰ menu, per device; `client/src/ui/remind.ts`, `server/src/push.ts`, `client/public/sw.js`): the
  browser subscribes with the server's key (`GET/POST /api/push`, `/api/push/off`); the server picks, every 15 minutes,
  what to tell a player who is away (`whatToTell`: 3+ ripe crops in a world they played, else their animals, else the
  daily gift with its streak) and sends it at most once a day, from 9 to 20 o'clock on their clock (`pushDue`). The
  service worker turns kind + number into words (de/en, as the device was set) and a tap opens `/?play=CODE`, which
  logs straight into that world. After logging in, the device's subscription is sent again (it moves to the account
  now logged in); logging out takes it away. The game asks once per device, at the right moment: when the
  "welcome back" card shows something was waiting (`offerReminders` in `ui/rewards.ts`), as a toast with "🔔 Yes".
  Toasts with a button are pushed out last when more toasts come (`trimToasts`).
- **Tap feedback:** every tap draws a small ring and clicks softly; a felled tree topples over, a mined rock crumbles
  into chips (`tileFx`). Phones buzz briefly for gathering, buying, levels and finds (`BUZZ` in `sfx.ts`, off with the
  sound). „🍃 Less motion“ in ☰ (or the phone's own setting) turns off confetti, falling trees and pulsing buttons
  (`client/src/motion.ts`, CSS class `calm`).
- **Every day something new** (`shared/src/daily.ts`, server side `server/src/features/daily.ts`, shown by
  `client/src/ui/today.ts`): three **daily tasks** picked for the player's level when the day begins (`TASKS`,
  `pickTasks`; progress in the stats keys `task0…2`, `taskN0…2`, `taskDone0…2`), each rewarded at once, a bonus for all
  three; the market **wants** two goods a day (+50 %, `sellPrice`); **events** for an hour, the same for everyone
  (`eventAt`: harvest festival +1 crop, fish swarm, lucky hour); the **album** in ☰ (`ALBUM`, stats `seen:<item>`,
  `page:<id>`; a full page pays once); after the 23 fixed goals **endless goals** (`endlessGoal`, stats `endless`).
  The small „📅“ line under the goal shows the tasks and the event; a tap opens the details.
- **Music 🎵:** `client/src/music.ts` plays soft chords, a bass and a melody wandering over a five-note scale (I–vi–IV–V
  by day; lower, slower and sparser at night and in the rain), plus island sounds: the sea swelling, birds by day,
  crickets at night, rain. Planned a little ahead on the Web Audio clock; its own switch in ☰ ("music" in
  localStorage); silent while muted or in the background.
- **Together 🎁🗼** (`shared/src/together.ts`, server `server/src/features/together.ts`): tap another player's figure
  to **give** them 10 coins or one thing at a time (within `GIFT_REACH` = 3 tiles; vehicles can't be given; hearts fly
  over). The **world projects** (`PROJECTS`) are built one after another: 🗼 lighthouse, 🌬️ windmill, ⚓ harbor. The one
  being built is saved as `project` in the world, the finished ones as `built` (`Landmark`s). The first thing brought
  at the market (tab „Bauwerk“) picks the site near the market (`pickSite`: the lighthouse on a point of the shore,
  the windmill on open land, the harbor at a shore with open water below for its pier; tile `LANDMARK`, owned by
  nobody); each full stage pays every member `reward` plus `perItem` coins per piece they brought (away players find
  it in their backpack). The buildings grow per stage (`client/src/landmarks.ts`). A finished one helps everybody for
  good: the lighthouse turns a beam at night and fish bite more at night (`LIGHTHOUSE_NIGHT_FISH`), the windmill turns
  its sails and bread takes less wheat (`recipeCost`), the harbor gets a boat and orders pay more (`orderPay`). Tapping
  a finished building says what it does. The **world ticker** (`news` messages, `client/src/ui/ticker.ts`) tells
  about the others: level 3+, a vehicle, a tropical fish, gold by luck, a full album page, all daily tasks, gifts, a
  building's stage, a gold badge.
- **Visiting boat ⛵** (`shared/src/visitor.ts`, server `features/visitor.ts`): a visitor stands by the market and the
  market has a "Boat" tab. Every day a wish of three things (sized for the island's highest level), brought by anybody
  and paid at once at twice the market price; when it is whole, everybody who helped gets a keepsake decoration. Two
  rare decorations (garden gnome, parasol, campfire that glows at night, fountain) are for sale for coins. They take no
  bag room, are placed under "Decorate" and come back when removed.
- **Island board 📌** (`shared/src/board.ts`, server `features/board.ts`; in the market tab "orders"): players sell goods
  to each other for a fixed 1.5 × market price, up to three offers each, also while the seller is away (they are told
  on coming back). Offered goods leave the seller until bought or taken back. Coins only move, none are made.
- **Companions 🐾** (`shared/src/pets.ts`): dog, cat, duckling or bunny, bought once in ☰ → figure; it trots after the
  figure and everybody sees it. Purely for joy (no effect on the economy).
- Building again what was just taken down gives no experience (`unbuilt`/`rebuilt` counters); goals still count it.
- **☰ menu:** four tabs — island (level, code, weekly ranks), collection (badges, album), figure, more (settings).
- **Bees 🐝** (`TILE.HIVE`, `BUILDS.hive`: 6 wood + 1 iron): a beehive carries a `honey` crop (`CROPS.honey`,
  `hive: true`) that is never sown or watered. Collecting it (the usual `harvest`, so „✨ Ready“, the tractor and prize
  crops work) gives 2 🍯 and starts the honey again (`crop: "honey"` in the option). Every flower bed or sunflower
  within `HIVE_REACH` (2) gives `HIVE_FLOWER_SAVE` (15 %) of the time as a head start, at most `HIVE_FLOWERS` (4)
  (`flowersNear`, `hiveStart`; the server counts them when the honey starts: `honeyStart` in `world.ts`). Only the
  builder collects. Taking it down gives the materials back and lets the bees go. Honey cake: 2 honey + 1 egg + 2
  wheat. Drawn as a straw skep (`tiles.ts`) with three bees buzzing around it (`twinkle` in `game.ts`, not with "less
  motion"); a tap tells how long and what the flowers do.
- **Badges 🏅 and this week 🏆** (`shared/src/badges.ts`): twelve badges (`BADGES`), each counting stats keys (a key
  ending in ":" counts every key it starts, e.g. all `build:`), with three steps (`tiers`: bronze, silver, gold).
  Each step pays `TIER_REWARD` once (30 / 120 / 400 coins + 1 gold); the paid step is stats `badge:<id>`. The server
  pays in `payBadges` (`features/rewards.ts`, from `sendInv` and on joining), all new steps on one card
  (`why: "badge"`); counters from before badges existed catch up the same way. A gold step is world news.
  **This week**: `countWeek` (called by `World.add`) keeps `wk:xp` and `wk:<WEEK_STATS>` for the week in stats `wk`
  (`weekOf`, Monday to Sunday, the same week as the season); a new week clears them. `{t: "ranks"}` answers with
  every member (`RankRow`: name, level, badge steps, this week's counters, online); the menu asks for it when it
  opens and lists everybody by this week's experience, plus who did most of each category (`ui/today.ts`).
- **Decorate and a house 🌸🏠** (`BUILDS` in `shared/src/farming.ts`): flower beds (coins; colour from the tile's
  position; walkable), bench, lantern (a night light, collected in `game.ts`), well, hedge (joins its neighbours) –
  folded into one „🌸 Decorate“ button (`DECO_BUILDS`, `ui/actions.ts`). A house grows on the spot: hut → cottage →
  manor (`house2`/`house3` are built `on` the stage before; taking one down goes a stage back).
- **Tools and the fishing moment 🪓🎣:** better tools (`TOOLS`, crafted or bought in the workshop) bring a little more
  (`TOOL_BONUS`: axe +1 wood, pickaxe +1 stone; the fine rod adds `FINE_ROD_BIG` to tropical fish and works as a rod).
  Casting sends `bite` (the tug comes after 0.9–2.6 s); a `reel` within `REEL_MS` (+ `REEL_SLACK_MS` for the network,
  timed on the server) adds `REEL_BONUS`/`REEL_BIG`; without one, the line comes in by itself as an ordinary catch
  (`fish`, `reel`, `stepFishing` in `server/src/features/market.ts`). On the client any tap reels in.
- **Recipe chains 🍱:** sandwich (bread + cheese) and feast (soup + pie + sandwich) in `RECIPES`.
- **Balance:** `tests/balance.test.ts` checks the economy (crops pay, slower ones a bit more per hour; cooking,
  orders, the workshop and the lighthouse always pay) and simulates a first hour.
- **Staying connected:** when the socket drops without an error from the server (a restart for an update, a short
  network gap), the client shows „📡 reconnecting“ and connects again for up to 90 s (`connect` in `game.ts`); the
  welcome refreshes everything. „🏠 Back to the start“ in ☰ (`home` message) frees a walled-in player; new islands
  always have a way from the start to the water (`shorePath` in `server/src/worldgen.ts`).
- **Look 👕:** shirt and hat colour from the ☰ menu (`look` message → stats key `look`, `lookCode`); sent with each
  player in `state`, drawn by `figureTexture(scene, id, look)` (`client/src/figure.ts`).
- **Clarity:** the market has one thing to do per tab (sell · orders · buy · building · boat),
  no explaining paragraphs: every row says what it is, how many I have and what it costs or brings (`marketParts` in
  `ui/sheets.ts`); "buy" is grouped (seeds with the picture of what they grow into, animals, tools, vehicles, other),
  and the market sheet is taller than the others. My things work the same way: three tabs (things with the room and
  "sell", animals with a badge for those hungry or ready, gear with where the vehicles stand) — `bagParts`, the help in ☰ folds out by topic,
  and up to three short messages stack above the bottom bar.
- **Sell everything 💰:** one button in the market sells all produce and food at once.
- **Map 🗺 and emotes:** the "Karte" button shows the whole world (`client/src/minimap.ts`) with players, markets,
  my storehouses and vehicles; tap to walk or fly there. 😊 (top right) shows a speech bubble over the figure for
  everyone (`EMOTES`, rate-limited by the server).
- **Look of things:** trees, rocks, open water and grass come in variants picked by the tile position; fields, paths
  and shores have soft edges; the meadows have light and dark patches (`Ambient.meadow`).
- **Landscape:** `client/src/tiles.ts` draws a texture atlas in code: grass variants with flowers, sand with a grassy
  fringe, water with shallow edges and foam where it meets land, fences and walls that join their neighbours, and
  objects with shadows on a second layer. The frame for each tile depends on its neighbours (`groundFrame`,
  `objectFrame`).
- **Atmosphere:** `client/src/ambient.ts` — a 24-minute day the same for everyone (`daytime.ts`), golden dusk and a
  blue night (about a quarter of the time) with a lantern glow around every figure, drifting cloud shadows, glints on
  the water, butterflies by day, fireflies at night and gulls over the sea.
- Step-by-step goals at the top lead new players through all of this. ☰ has the invite code, help and "leave".
- **Comfort** (`client/src/ui/comfort.ts`): "🔠 Text size" in ☰ zooms the whole interface (CSS `zoom` on the HUD and
  the bottom bar, `body.bigText`); "💬 Send an idea or a problem" posts to `/api/feedback`; browser errors go to
  `/api/report` (five per visit, each once); both land in `server/src/reports.ts` for the admin area. While the game
  loads, `index.html` shows a running bar and a tip that the last visit kept in `localStorage` (`bootTips` in
  `i18n.ts`). The map marks ripe fields and my hungry or ready animals.

All content is data in `shared/src/` (see docs/ARCHITECTURE.md) (`ITEMS` with prices, `CROPS`, `BUILDS`, `ANIMALS`, `RECIPES`, and `actionsAt` = the rules,
used by both server and client). Tile graphics: `client/src/tiles.ts`. Texts and goals: `client/src/i18n.ts`.
Old saves are converted on load (`server/src/manager.ts`, `migrate`).
