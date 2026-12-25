// German or English: the player's own choice (☰ menu or the login screen), else the browser's language.
import { HARBOR_ORDER_BONUS, ITEMS, PET_ICONS, type PetId, LIGHTHOUSE_NIGHT_FISH, MILL_WHEAT_SAVE, PROJECT_BY_ID } from "@mpgame/shared";
import type { AnimalKind, BadgeId, CropId, EventKind, ItemId, NewsKind, ProjectId, Season } from "@mpgame/shared";

const chosen = (() => { try { return globalThis.localStorage?.getItem("lang"); } catch { return null; } })(); // (none in tests)
export const lang: "de" | "en" = chosen === "de" || chosen === "en" ? chosen
  : (navigator.language || "en").toLowerCase().startsWith("de") ? "de" : "en";
/** Switch to the other language (the page starts again, so every text is in it). */
export function switchLang() {
  localStorage.setItem("lang", lang === "de" ? "en" : "de");
  location.reload();
}
/** The button that switches: it names the other language in that language, so it can be found either way. */
export const otherLang = () => (lang === "de" ? "🌐 English" : "🌐 Deutsch");

const en = {
  tagline: "Gather · farm · build – together", login: "Log in", register: "Create new account", passwordPh: "Password", logout: "Log out", changePw: "🔑 Password",
  oldPwPh: "Current password", newPwPh: "New password", newPw2Ph: "New password again", save: "Save", cancel: "Cancel",
  mustChangeNote: "Please choose your own password first.", pwMismatch: "The two new passwords are different.",
  pwChanged: "Password changed.", back2: "Back", worlds: "Worlds", players: "Players",
  nameShort: "The name needs at least 3 letters or digits.", nameTaken: "This name is taken – please choose another.",
  passwordShort: "The password needs at least 4 characters.", wrongLogin: "Name or password is wrong.",
  wrongPassword: "The current password is wrong.",
  tabVisit: "Boat", visitName: "⛵ Visiting boat", visitTitle: "⛵ Today's wish", visitHint: "Everybody can bring something – each piece is paid twice the market price. A new wish comes every day.",
  visitKeepsake: "All three together: everybody who helped also gets {0}.", visitDone: "🎉 Wish fulfilled! Come back tomorrow for a new one.",
  visitHelpers: "Helping today: {0}", visitShop: "Rare things aboard today", visitShopHint: "Then tap grass → „🌸 Decorate“ to place it.",
  visitGot: "A thank-you from the boat!", boardTitle: "📌 Island board", boardHint: "Sell things to each other – also while the other one is away.", boardPut: "Put something up", boardOffer: "Offer {0} · {1} 🪙", boardBuy: "{0} 🪙", boardBack: "Take back", boardMine: "yours – {0} 🪙 when bought", boardSold: "📌 Somebody bought from you: +{0} 🪙", petTitle: "🐾 Companion", petHint: "Trots after you and everybody sees it. Buy once, keep forever.", petTake: "Take along", petHome: "Send home", petAlong: "with you", petWaits: "waits at home",
  pet_dog: "Dog", pet_cat: "Cat", pet_duck: "Duckling", pet_bunny: "Bunny", visitLine: "⛵ Boat: {0}", visitOwned: "you have {0}", tabIsland: "Island", tabCollect: "Collection", tabLook: "Look", tabSettings: "Settings", tooManyWorlds: "You already have 10 worlds of your own.", samePassword: "The new password must be different.",
  tooMany: "Too many wrong tries. Please wait 10 minutes.", tooManyNew: "Too many new accounts from here – please try again in an hour.", notYourself: "You can't do that to your own account.",
  fillIn: "Please enter name and password.",
  enter: "Enter", del: "Delete", deleteAll: "Delete all worlds", confirmDelWorld: "Delete world „{0}“ for good?",
  confirmDelAll: "Really delete ALL {0} worlds for good?", confirmDelUser: "Delete player „{0}“? Their worlds stay.",
  newPwFor: "New password for {0}:", makeAdmin: "Make admin", removeAdmin: "Remove admin",
  owner: "Owner", members: "Players", created: "created", lastLogin: "last login", never: "never",
  noneYet: "Nothing here yet.", deletedN: "{0} world(s) deleted.",
  namePh: "Your name", play: "Play", yourWorlds: "Your worlds", noWorlds: "No worlds yet – create one!",
  newWorldPh: "New world name", create: "Create", joinPh: "Join code", join: "Join", online: "online",
  code: "Code", leave: "Leave world", connecting: "Connecting…", version: "Version",
  retrying: "Server not reachable – trying again…", install: "📲 Install as app", centerTitle: "Back to your figure", help: "How to play", close: "Close", menu: "Menu",
  backpack: "Things", market: "Market", invite: "Invite friends with this code:",
  free: "free", costs: "costs", missing: "missing", grows: "grows", gives: "gives", back: "back",
  needMore: "You're missing {0}. You can buy seeds at the market 🏪.",
  needMaterial: "You're missing {0}. Chop trees 🪵 or mine rocks 🪨.",
  materials: "Materials", seedsGroup: "Seeds", produce: "Harvest", tools: "Vehicles", empty: "empty",
  workshop: "Workshop", workshopHint: "Build it yourself from materials:", build: "Build", owned: "you have one",
  tractorInfo: "faster · harvests and sows while driving",
  ironInfo: "from iron ore (rust-brown rocks)",
  sell: "Sell", buy: "Buy", all: "all", each: "each", sellHint: "Sell what you gathered or harvested for coins:",
  buyHint: "Buy seeds. Better seeds take longer to grow, but earn more:", nothingToSell: "Nothing to sell yet.",
  growing: "{0} is growing – ready in {1}",
  blocked: "Can't get there. Chop trees or mine rocks to open a path.",
  inTheWay: "Somebody is standing there – step aside first.",
  cantAfford: "You don't have enough for that.",
  gone: "That's no longer possible here.", notYours: "Somebody else built that – only they can change it.",
  notYoursBy: "{0} built that – only {0} can change it.",
  infoRipe: "{0} is ripe – tap to harvest",
  hiveBusy: "🐝 The bees are at work – honey in {0}", hiveFlowers: "🌸 {0} flower beds nearby: {1} % sooner", hiveNoFlowers: "🌸 Flower beds nearby make them quicker",
  hiveRipe: "🍯 Honey is ready – tap to collect", ownMine: "yours", ownBy: "belongs to {0}", ownAll: "belongs to everyone", someone: "somebody else",
  notHere: "Not possible here.", done: "✓ Done", repeatHint: "tap or swipe over tiles", waiting: "{0} waiting", youHave: "you have {0}",
  full: "No more room for your things! Sell something at the market 🏪, or build a storehouse 🏚: +500 room, wherever it stands.",
  undo: "↩ Undo",
  fullMoreStore: "Sell something at the market 🏪 – or build another storehouse 🏚: +{0} room.", fullMarket: "🏪 To the market",
  roomInUse: "Not now: your things need its room. Sell something first.", roomUsed: "{0} of {1} room used",
  roomInfo: "Everything you have is right here – wherever you are. Nothing to carry or store.", roomFrom: "Room: {0}",
  roomMore: "More room: a storehouse 🏚 (12 🪵 + 6 🪨) +{0}, a trailer 🛞 +{1}, the plane ✈️ +{2} – wherever they stand.",
  storeRoom: "+{0} room for your things", showThings: "My things",
  fullNow: "🎒 No more room ({0}/{1}).",
  fullMore: "Sell something at the market 🏪 – or build a storehouse 🏚 (12 🪵 + 6 🪨): +{0} room, wherever it stands.",
  textSize: "🔠 Text size", textNormal: "normal", textBig: "big",
  feedback: "💬 Send an idea or a problem", feedbackTitle: "💬 Ideas and problems",
  feedbackHint: "What do you like, what is missing, what doesn't work? The people running this island read it.",
  feedbackPh: "Write here …", feedbackSend: "Send", feedbackThanks: "💬 Thank you – it has arrived!", feedbackFail: "Couldn't send it – please try again later.",
  numbers: "📊 Numbers", numbersHint: "Only sums over all worlds – no names. An island is one player in one world.",
  numPlayers: "{0} players", numActive: "{0} played today, {1} this week", numWorlds: "{0} worlds, {1} islands",
  numGoals: "Islands by goals reached", numLevels: "Islands by level", numStuck: "Where islands stopped (the next goal)", goalN: "goal {0}",
  numTotals: "Altogether", numTotalsLine: "🌾 {0} harvests · 🎣 {1} fish · 🍳 {2} dishes · 📜 {3} orders · 💧 {4} times watered",
  reports: "💬 Reports", reportsNone: "No reports yet.", reportFeedback: "Idea/problem", reportError: "Error in the browser", clearReports: "Clear the list",
  mapRipe: "ripe", mapHungry: "hungry", mapReady: "ready to collect",
  /** loading tips, separated by "|" (kept in the browser for the next start: see index.html) */
  bootTips: "Tip: drag on your figure and it follows your finger.|Tip: hold a finger on anything – it tells you what it is and whose.|Tip: „✨ Ready“ collects the nearest ripe crop for you.|Tip: a storehouse next to your fields saves long walks.|Tip: at night the rare 🐡 night fish bites.|Tip: 🌰 season seeds grow into this week's plant.|Tip: swipe over many tiles to do them one after another.|Tip: tap another player to give them something.|Tip: flower beds around a 🐝 beehive make honey sooner.|Tip: look along the beach now and then – sometimes there is a message in a bottle.",
  notEmpty: "Empty it first.",
  farFromMarket: "You can only trade at the market stall 🏪 – walk there first.",
  cantLand: "You can't land here – fly over grass, sand or a path.", flying: "Not while flying – land first.",
  rocketInfo: "shoots at other people's planes ✈️",
  tooFar: "Too far away – a rocket reaches 10 tiles.", noRocket: "You have no rocket – buy some at the market 🚀",
  hit: "🚀 {0} hit your plane!", shotDown: "💥 {0} shot down your plane! You landed with a parachute.",
  load: "{0}/{1} full",
  weapons: "Gear", rodInfo: "fish at the shore 🐟", fishInfo: "sells for {0} 🪙", orderLine: "+{0} 🪙 · you have {1}/{2}", vehicles: "Vehicles", here: "✅ You are here.", away: "📍 {0} tiles away – the buttons work there",
  goThere: "🚶 Go there", flyThere: "✈️ Fly there", sellFor: "Sell +{0} 🪙",
  trailerInfo: "+{0} room · behind the tractor",
  noVehicles: "No vehicles yet. At the market you can buy or build a tractor, a trailer and a plane.",
  standsAway: "stands {0} tiles away", standsHere: "stands right here", youDrive: "you are driving it", youFly: "you are flying it", behindYou: "hitched behind your tractor",
  open: "Open", getIn: "🚜 Get on", getOff: "🚶 Get off", hitchOn: "🔗 Hitch on", hitchOff: "🛞 Leave trailer here",
  needTractor: "Get on your tractor first, then drive here to hitch the trailer.",
  needRod: "You need a fishing rod 🎣 – buy one at the market or build it from 3 🪵.", noBite: "Nothing bit…", caught: "Caught: {0}", needs: "needs",
  orders: "Orders", deliver: "Deliver", orderDone: "{0} delivered {1} (+{2} 🪙)", youDelivered: "Order done: +{0} 🪙 🎉",
  map: "Map", mapHint: "Tap a spot to go there.", mapFly: "Tap a spot to fly there.", emotes: "Say hello",
  tooManyAnimals: "You already have 12 animals.", needFeed: "You need 🌾 wheat to feed it.", notReady: "Not yet – come back later.",
  feed: "Feed", collect: "Collect", follow: "Come along", stay: "Stay here", sellAnimal: "Sell", hungry: "is hungry", readyIn: "ready in {0}", readyNow: "ready!",
  followsYou: "follows you", staysHere: "stays here", everyTime: "{0} every {1}", eats: "eats", woodsFaster: "🌳 twice as fast near the woods", inWoods: "🌳 near the woods: twice as fast", myAnimals: "My animals", walksThere: "walks there", cookTitle: "Kitchen",
  foodGroup: "Food", sellAll: "Sell everything", sellAtMarket: "To the market: sell {0} things (+{1} 🪙)", roomGrew: "{0} +{1} room – now {2} for your things",
  sellAllHint: "all harvest, catch and food you have", level: "Level {0}", levelUp: "⭐ Level {0}! Well done!", xpLine: "{0} / {1} experience",
  rain: "🌧 It's raining – the fish bite better, and the rain waters the fields.",
  needCan: "You need a watering can 🪣 – market (20 🪙) or workshop (2 🔩).", canHint: "🪣 watering makes it ripe sooner",
  canInfo: "fields ripen a quarter sooner", rainStop: "🌤 The rain stops.", snow: "❄️ It's snowing – the fish bite better now.",
  morning: "☀️ Good morning!", evening: "🌙 Night falls – the fireflies come out, and a rare 🐡 night fish bites.",
  goesThere: "walks there", drivesThere: "drives there", needTractorShort: "get on your tractor first",
  vehiclesTapHint: "Tap a vehicle on the map to get in. The trailer and the plane give your things more room, wherever they stand.",
  goToMarket: "🧭 Walk to the market", atMarket: "You are at the market stall.",
  notAtMarket: "Trading works only at the market stall 🏪 in the middle of the island.",
  goCloser: "Walk next to the storehouse to put things in or take them out.", storeEmpty: "Nothing stored yet.",
  takeOff: "✈️ Take off", land: "🛬 Land", planeInfo: "flies anywhere · +{0} room",
  goldInfo: "from gold ore on the rocky island – for the plane",
  rammed: "🚜 {0} rammed your {1}!", broken: "💥 {0} broke your {1} with a tractor!",
  whileAway: "While you were away: {0}", sound: "Sound & vibration", on: "on", off: "off",
  goal: "Goal {0}/{1}", goalDone: "✅ Goal done!",
  lucky: "✨ Lucky find!", prize: "✨ Prize crop!", beachFind: "🌊 Washed up:", bottleTitle: "A message in a bottle!",
  bottleSub: "Inside: a treasure map. The ✖ shows where a chest is buried – on the map 🗺 and on the island.", treasureTitle: "Treasure!",
  treasureSub: "You dug up the chest.", treasureHint: "✖ Your treasure: {0} tiles to the {1}", showMap: "🗺 Show me",
  dirs: "east|south-east|south|south-west|west|north-west|north|north-east", seasonLeft: "{0} more days", seasonLast: "last day",
  seasonHint: "🌰 Season seeds grow into {0} now.", combo: "Combo", great: "Great!", claim: "Collect", reward: "Reward",
  levelTitle: "Level {0}!", levelSub: "You are getting better and better. Here is your reward:",
  goalTitle: "Goal done!", goalClaim: "🎉 Goal done: {0} · tap to collect {1}",
  dailyTitle: "Daily gift", dailyDay: "Day {0}", dailyHint: "Come back every day: the gift gets bigger. Day 7 brings gold! A missed day only costs one step.",
  dailyOpen: "🎁 Open", dailyGot: "Day {0} in a row 🔥", streak: "🔥 {0} days in a row",
  calm: "Less motion", music: "Music & island sounds", welcomeBack: "Welcome back!", awayFor: "You were away for {0}.", awayReady: "Ready now: {0}",
  harvestAll: "✨ Harvest all ({0})", letsGo: "Let's go!", hours: "{0} h", minutes: "{0} min",
  today: "Today", tasksTitle: "📅 Today's tasks", taskDone: "Daily task done!", tasksAll: "All of today's tasks done!",
  tasksAllHint: "Do all three for {0} on top. New tasks every day.", tasksNone: "New tasks come tomorrow.",
  wanted: "🔥 wanted today", wantedLine: "Wanted today (+50 %): {0}", eventLeft: "{0} left",
  album: "📖 Album", albumHint: "Everything you find once gets its place. A full page brings a reward.",
  albumNew: "📖 New in the album: {0}", albumPage: "Album page full!", endlessHow: "Counted since you started: {0} of {1}.",
  remind: "Reminders", remindAsk: "🔔 Shall your phone tell you when something is ready? At most once a day.", remindYes: "🔔 Yes",
  remindOn: "🔔 Reminders on: at most one a day, in the daytime – e.g. when your crops are ripe.",
  remindOff: "🔕 No more reminders on this device.", remindDenied: "🔕 The browser doesn't allow it – allow notifications for this page in its settings.",
  remindFail: "Reminders don't work in this browser right now.",
  remindIphone: "🔔 Reminders on the iPhone: first add the game to the home screen (Share → „Add to Home Screen“), then switch them on here.",
  removed1: "🔨 Taken down: +{0}", removedN: "🔨 {0} taken down: +{1}",
  badgesTitle: "🏅 Badges", badgesHint: "Do a thing often: bronze, silver, gold – every step brings a reward. Tap a badge to see how far you are.",
  badgeGot: "New badge!", badgesGot: "{0} new badges!", badgeAll: "all three done", badgeTap: "{0} {1}: {2} of {3} {4} – {5} next",
  ranksTitle: "🏆 This week", ranksHint: "Experience this week, everybody in this world. On Monday it starts again from zero.",
  ranksAlone: "Only you so far – share the code below, then you can compare yourselves here.", ranksBest: "Most this week: {0}",
  ranksWait: "…", ranksXp: "{0} XP",
  readyLine: "✨ Ready", readyHint: "tap: collect the nearest",
  giftTooFar: "Walk closer to give something (3 tiles).", theirBagFull: "They have no room left – nothing more fits.",
  giftTitle: "🎁 Give {0} something", giftHint: "each tap gives one", giftCoins: "10 coins", giftGot: "🎁 {0} gave you {1}!",
  giftSent: "🎁 You gave {0}: {1}", giftNothing: "You have nothing to give yet.", tickerGift: "🎁 {0} gave {1} a present",
  tabProject: "Building", projectTitle: "{0} – everybody builds it", projectsTitle: "🏛️ Buildings",
  projectsAllDone: "🎉 Your world has built everything: the lighthouse, the windmill and the harbor. Thanks, everybody!",
  projectsBuilt: "Already standing", projectGood: "Finished, it helps everybody: {0}",
  goodLighthouse: "at night fish bite {0} % more often (and it shines)", goodWindmill: "bread takes {0} 🌾 less",
  goodHarbor: "orders pay {0} % more",
  projectStage: "Stage {0} of {1}: {2}", bringAll: "Bring {0}", projectDone: "🎉 The {0} is finished!",
  projectStageDone: "{0}: stage {1} done!", projectShare: "+{0} 🪙 extra for what you brought", projectThanks: "Thanks to everybody who helped!",
  projectAt: "{0}: bring materials at the market (tab „Building“).", stageRewardLine: "Reward for everybody: {0} · +{1} 🪙 per piece you bring",
  decoHint: "just for joy · taking it down gives everything back", decoBack: "Back", lookTitle: "👕 Your look",
  lookShirt: "Shirt", lookHat: "Hat", lookAuto: "as before",
  axeInfo: "+1 🪵 for every tree", pickaxeInfo: "+1 🪨 for every rock", fineRodInfo: "more tropical fish 🐠",
  reconnecting: "📡 Connection lost – reconnecting …", goHome: "🏠 Back to the start", goneHome: "🏠 Back at the start.",
  perfectCatch: "✨ Perfect timing!", fishTip: "🎣 Wait for the ❗ – then tap quickly for a better catch.",
  tabThings: "Things", tabAnimals: "Animals", tabGear: "Gear", moreRoom: "More room", nothingYet: "Nothing here yet.",
  buyAnimals: "Buy animals at the market", buyGear: "Tools and vehicles at the market", store: "Storehouse",
  tabOrders: "Orders", grpGoods: "🌾 Harvest & food", grpMaterial: "🪵 Materials", grpOther: "🎒 Other", grpSeeds: "🌱 Seeds",
  grpAnimals: "🐾 Animals", grpTools: "🔧 Tools", grpVehicles: "🚜 Vehicles", priceEach: "{0} 🪙 each", allFor: "all +{0} 🪙",
  noOrders: "No orders right now – new ones come soon.", buyN: "{0} for {1} 🪙", orBuild: "or build: {0}",
  tabSell: "Sell", tabBuy: "Buy", allDone: "🎉 All goals done! Keep building your island.",
  helpText: `<b>Rewards 🎁</b><br>• Every goal at the top brings a reward – tap it when it turns green.<br>• Every level brings coins (every 5th also gold).<br>• A gift waits every day; days in a row make it bigger.<br>• Gathering quickly one thing after another makes a combo – and now and then there is a ✨ lucky find.<br>• „✨ Ready“ at the top left: ripe crops and full animals nearby – tap it and your figure collects the nearest.<br>• 🔔 In ☰ you can switch on reminders: at most one a day, in the daytime, when crops are ripe or your gift is waiting.<br><br><b>Moving</b><br>• Tap a spot: your figure walks there.<br>• Hold a finger on something: what it is, what it is for and whose it is. A thin coloured edge shows who built what.<br>• Press on your figure and drag: it follows your finger.<br>• Drag the landscape to look around, pinch to zoom. 📍 brings you back.<br><br><b>Gathering</b> – just tap it:<br>• Tree 🌳 → 2 🪵 wood + 1 sapling<br>• Rock → 2 🪨 stone<br>• Iron ore (rust-brown rock) → 1 🔩 iron + 1 🪨<br>• Gold ore (only on the rocky island) → 1 🥇 gold + 1 🪨<br>• Ripe crop (sparkles) → harvest<br><br><b>Farming</b><br>1. Tap grass → „Make a field“<br>2. Tap the field → sow wheat, carrots or pumpkins<br>3. Wait: wheat 4 min, carrots 8 min, pumpkin 15 min – you see it grow. When it sparkles, tap to harvest. You always get a seed back.<br>4. With a 🪣 watering can (market or workshop) tap a growing field: it is ripe a quarter sooner. Rain waters every field by itself.<br><br><b>Your things 🎒 and room</b><br>Everything you have is in one place – your things (bottom: „🎒 Things“). Nothing to carry around, store or load: you can use everything anywhere and sell it at the market. There is room for 50 things; every storehouse 🏚 (12 🪵 + 6 🪨) adds 500, a trailer 🛞 100, the plane ✈️ 150 – wherever they stand. Coins and vehicles take no room; 🗑 throws something away.<br><br><b>Market 🏪</b><br>The market is a stall in the middle of the island: bring your goods there to sell them and buy seeds. Its <b>workshop</b> builds a 🚜 tractor (10 🪵 + 5 🔩), a 🛞 trailer (8 🪵 + 4 🔩) and a ✈️ plane (20 🪵 + 20 🔩 + 10 🥇).<br><br><b>Vehicles 🚜🛞✈️</b><br>Vehicles stand somewhere on the map (yellow dot = yours). Tap yours: buttons to get on / take off / hitch – your figure walks there by itself.<br><br><b>Animals 🐔🐑🐄🐖</b><br>Buy chickens, sheep, cows and pigs at the market. A new animal follows you; tap it → „Stay here“ and it grazes there (a fence keeps it together). Feed it 🌾 wheat (a pig: 2 🥕 carrots): then it gives 🥚 eggs, 🧶 wool, 🥛 milk or 🍄 truffles – the sign above it shows when. A pig digs twice as fast near the woods (3 trees or more around it). Collecting feeds it again at once if you have its food.<br><br><b>Kitchen 🍳</b><br>Build a kitchen (8 🪨 + 6 🪵 + 1 🔩) and tap it: 🍞 bread (3 🌾), 🍲 fish soup (2 🐟 + 1 🥕), 🧀 cheese (2 🥛), 🥧 pumpkin pie (1 🎃 + 2 🥚 + 2 🌾), 🍰 honey cake (2 🍯 + 1 🥚 + 2 🌾), 🥖 truffle bread (1 🍞 + 1 🍄). Food earns much more than what goes into it.<br><br><b>Bees 🐝</b><br>Tap grass → „Beehive“ (6 🪵 + 1 🔩). Its bees make 2 🍯 honey by themselves (in 12 minutes); when it glows, tap it to collect – and they start again. Every flower bed 🌸 (or sunflower) up to 2 tiles away makes them 15 % quicker, four at most.<br><br><b>Levels ⭐ and weather 🌧</b><br>Everything you do earns experience, level by level (shown next to your name). Now and then it rains – the fish bite better then.<br><br><b>Badges 🏅 and this week 🏆</b><br>• Doing a thing often earns a badge: bronze, silver, gold – each step pays coins (gold also a 🥇). In ☰ you see how far you are; tap a badge.<br>• „This week“ in ☰ compares everybody in your world by the experience they earned since Monday, and who harvested, fished, cooked and delivered the most.<br><br><b>Fishing 🎣</b><br>With a fishing rod (market 25 🪙 or 3 🪵 in the workshop) tap water at the shore → „Fish“. Mostly a 🐟 fish bites, sometimes a valuable 🐠 tropical fish – or an old purse. Where someone just fished, nothing bites for a while: move along a bit.<br><br><b>Beach 🌊 and treasure 🧭</b><br>Now and then the sea washes something up on the beach (driftwood and a shell on the sand). Tap it: wood, 🐚 shells, a rare 🪸 coral, seeds – or a 🍾 message in a bottle with a treasure map. Then a ✖ shows where a chest is buried, on the map and on the island; walk there and tap the ✖ to dig it up.<br><br><b>Orders 📜</b><br>The market shows three orders for all players of your world. Whoever brings the things first gets the reward (about twice the selling price).<br><br><b>Together 🎁🗼</b><br>• Tap another player's figure to give them something: 10 coins or one thing per tap (stand within 3 tiles).<br>• Your world builds together: first a 🗼 lighthouse, then a 🌬️ windmill, then a ⚓ harbor. Bring materials at the market (tab „Building“). Every finished stage rewards everybody – and whoever helped gets extra coins for every piece.<br>• What is finished helps everybody for good: with the lighthouse more fish bite at night, the windmill makes bread cheaper (2 🌾 instead of 3), the harbor pays a quarter more for orders. Tap a building: it tells what it does.<br>• The green line at the top tells what the others just did.<br><br><b>Decorate and your house 🌸🏠</b><br>• Tap grass → „Decorate“: flower beds, a bench, a lantern (it glows at night), a well, a hedge.<br>• „Build a house“ (20 🪵 + 10 🪨) puts up a hut; tap it to make it a cottage and then a manor.<br>• In ☰ choose your shirt and hat colour.<br><br><b>Better tools and fishing 🪓🎣</b><br>• The workshop at the market builds a good axe (+1 🪵 per tree), a pickaxe (+1 🪨 per rock) and a fine rod (more tropical fish).<br>• When fishing, watch the float: when a ❗ appears, tap quickly – a better catch. If you don't, you still get an ordinary one.<br>• Recipe chains: bread + cheese → sandwich; fish soup + pumpkin pie + sandwich → a feast.<br><br><b>Map 🗺 and saying hello 👋</b><br>„🗺 Map“ at the bottom shows the whole world with all players – tap a spot and you walk (or fly) there. „😊“ (top right) shows a speech bubble above your figure.<br><br><b>Day and night</b><br>A day lasts 24 minutes. At night it gets dark, your figure carries a lantern, and fireflies come out.<br><br><b>Seasons 🌸☀️🍂❄️</b><br>Every week has its season (shown in the line under the goal): other colours, and in winter snow. 🌰 Season seeds (market, 8 🪙) grow into the plant of the season: 🍓 strawberries in spring, 🌻 sunflowers in summer, 🌽 corn in autumn, 🥬 winter cabbage in winter. At night the rare 🐡 night fish bites. Now and then a harvest is a ✨ prize crop with more in it.<br><br><b>Tractor 🚜</b><br>Faster, and it works while driving: ripe crops next to it are harvested by themselves. Choose an action for many tiles (e.g. „Sow wheat“) and it sows every free field you drive past; with „Make a field“ or „Stone path“ it works the ground under it.<br><br><b>Ramming 💥</b><br>Drive your tractor against someone else's fence, gate or scarecrow (or tap it → „Ram“): a fence breaks after 3 hits, a gate after 4. Damage heals by itself, one hit a minute. The owner gets a message. A <b>stone wall</b> (3 🪨 + 1 🔩) stops every tractor.<br><br><b>Other islands 🌉</b><br>In the east are a rocky island (lots of iron, the only gold) and a forest island. Tap water at the shore → „Bridge“ (2 🪵 + 1 🪨 per piece) and build over the sea, piece by piece. Everybody can use bridges.<br><br><b>Plane ✈️</b><br>„Take off“ (button at the top), then tap where you want to go: the plane flies there – over water, fences and woods – and lands by itself (next to it, if the spot itself is no place to land). It gets you to the rocky island quickly. You can't work while flying.<br><br><b>Rockets 🚀 and anti-aircraft</b><br>Buy rockets at the market (20 coins). Tap someone else's plane while it flies within 10 tiles: a rocket hits 3 times out of 4, after 3 hits the plane is shot down – it is lost, the pilot lands with a parachute, and what no longer has room is lost. An <b>anti-aircraft gun</b> (10 🪨 + 5 🔩, tap grass) shoots every 4 seconds at other people's planes within 6 tiles. A damaged plane repairs itself, one hit a minute.<br><br><b>Building</b><br>Tap grass or sand: fences, gates, walls, floors, paths, scarecrows, storehouses, anti-aircraft guns. Tap something you built to take it down – you get the materials back. Only you can change what you built.<br><br><b>Garden with a gate</b><br>Fences keep other players out. Tap a piece of fence → „Gate“: only you can walk through your gate (green knob); for others it is closed (red knob).<br><br><b>Many tiles at once</b><br>A chosen action stays active (orange bar at the bottom): just tap more tiles, or swipe over many at once – your figure does them one after another. Tap one again to take it back. While it is active, move the map with two fingers. „✓ Done“ ends it.`,
};
type Dict = typeof en;

const de: Dict = {
  tagline: "Sammeln · anbauen · bauen – gemeinsam", login: "Anmelden", register: "Neues Konto erstellen", passwordPh: "Passwort", logout: "Abmelden", changePw: "🔑 Passwort",
  oldPwPh: "Bisheriges Passwort", newPwPh: "Neues Passwort", newPw2Ph: "Neues Passwort wiederholen", save: "Speichern", cancel: "Abbrechen",
  mustChangeNote: "Bitte wähle zuerst ein eigenes Passwort.", pwMismatch: "Die beiden neuen Passwörter sind verschieden.",
  pwChanged: "Passwort geändert.", back2: "Zurück", worlds: "Welten", players: "Spieler",
  nameShort: "Der Name braucht mindestens 3 Buchstaben oder Ziffern.", nameTaken: "Diesen Namen gibt es schon – bitte einen anderen wählen.",
  passwordShort: "Das Passwort braucht mindestens 4 Zeichen.", wrongLogin: "Name oder Passwort stimmt nicht.",
  wrongPassword: "Das bisherige Passwort stimmt nicht.", tooManyWorlds: "Du hast schon 10 eigene Welten.",
  tabVisit: "Boot", visitName: "⛵ Besuchsboot", visitTitle: "⛵ Wunsch von heute", visitHint: "Alle können etwas bringen – jedes Stück wird doppelt so gut bezahlt wie am Markt. Jeden Tag gibt es einen neuen Wunsch.",
  visitKeepsake: "Alles zusammen: Wer geholfen hat, bekommt außerdem {0}.", visitDone: "🎉 Wunsch erfüllt! Morgen gibt es einen neuen.",
  visitHelpers: "Heute geholfen: {0}", visitShop: "Seltenes an Bord", visitShopHint: "Dann auf Gras tippen → „🌸 Dekorieren“, um es aufzustellen.",
  visitGot: "Ein Dankeschön vom Boot!", boardTitle: "📌 Inselbrett", boardHint: "Verkauft euch gegenseitig Sachen – auch wenn der andere gerade weg ist.", boardPut: "Selbst etwas anbieten", boardOffer: "{0} anbieten · {1} 🪙", boardBuy: "{0} 🪙", boardBack: "Zurücknehmen", boardMine: "von dir – {0} 🪙, wenn es jemand kauft", boardSold: "📌 Jemand hat bei dir gekauft: +{0} 🪙", petTitle: "🐾 Begleiter", petHint: "Läuft dir hinterher und alle sehen es. Einmal kaufen, für immer behalten.", petTake: "Mitnehmen", petHome: "Heimschicken", petAlong: "bei dir", petWaits: "wartet daheim",
  pet_dog: "Hund", pet_cat: "Katze", pet_duck: "Entchen", pet_bunny: "Häschen", visitLine: "⛵ Boot: {0}", visitOwned: "du hast {0}", tabIsland: "Insel", tabCollect: "Sammlung", tabLook: "Figur", tabSettings: "Mehr", samePassword: "Das neue Passwort muss anders sein.",
  tooMany: "Zu viele falsche Versuche. Bitte 10 Minuten warten.", tooManyNew: "Zu viele neue Konten von hier aus – bitte in einer Stunde nochmal.", notYourself: "Das geht nicht mit deinem eigenen Konto.",
  fillIn: "Bitte Name und Passwort eingeben.",
  enter: "Betreten", del: "Löschen", deleteAll: "Alle Welten löschen", confirmDelWorld: "Welt „{0}“ endgültig löschen?",
  confirmDelAll: "Wirklich ALLE {0} Welten endgültig löschen?", confirmDelUser: "Spieler „{0}“ löschen? Seine Welten bleiben erhalten.",
  newPwFor: "Neues Passwort für {0}:", makeAdmin: "Zum Admin machen", removeAdmin: "Admin entfernen",
  owner: "Besitzer", members: "Spieler", created: "erstellt", lastLogin: "zuletzt angemeldet", never: "nie",
  noneYet: "Noch nichts da.", deletedN: "{0} Welt(en) gelöscht.",
  namePh: "Dein Name", play: "Spielen", yourWorlds: "Deine Welten", noWorlds: "Noch keine Welt – erstelle eine!",
  newWorldPh: "Name der neuen Welt", create: "Erstellen", joinPh: "Beitritts-Code", join: "Beitreten", online: "online",
  code: "Code", leave: "Welt verlassen", connecting: "Verbinde…", version: "Version",
  retrying: "Server nicht erreichbar – neuer Versuch…", install: "📲 Als App installieren", centerTitle: "Zurück zur Figur", help: "So geht's", close: "Schließen", menu: "Menü",
  backpack: "Vorrat", market: "Markt", invite: "Lade Freunde mit diesem Code ein:",
  free: "kostenlos", costs: "kostet", missing: "fehlt", grows: "wächst", gives: "bringt", back: "zurück",
  needMore: "Dir fehlt {0}. Samen kannst du im Markt 🏪 kaufen.",
  needMaterial: "Dir fehlt {0}. Fälle Bäume 🪵 oder baue Felsen ab 🪨.",
  materials: "Material", seedsGroup: "Saatgut", produce: "Ernte", tools: "Fahrzeuge", empty: "leer",
  workshop: "Werkstatt", workshopHint: "Selbst bauen aus Material:", build: "Bauen", owned: "hast du schon",
  tractorInfo: "schneller · erntet und sät beim Fahren",
  ironInfo: "aus Eisenerz (rostbraune Felsen)",
  sell: "Verkaufen", buy: "Kaufen", all: "alle", each: "je", sellHint: "Verkaufe Gesammeltes und Geerntetes für Münzen:",
  buyHint: "Kaufe Samen. Bessere Samen wachsen länger, bringen aber mehr:", nothingToSell: "Noch nichts zu verkaufen.",
  growing: "{0} wächst – fertig in {1}",
  blocked: "Da komme ich nicht hin. Bäume fällen oder Felsen abbauen öffnet Wege.",
  inTheWay: "Da steht jemand – geh erst einen Schritt zur Seite.",
  cantAfford: "Dafür hast du nicht genug.",
  gone: "Das geht hier nicht mehr.", notYours: "Das hat jemand anderes gebaut – nur wer es gebaut hat, kann es ändern.",
  notYoursBy: "Das hat {0} gebaut – nur {0} kann es ändern.",
  infoRipe: "{0} ist reif – antippen zum Ernten",
  hiveBusy: "🐝 Die Bienen sind fleißig – Honig in {0}", hiveFlowers: "🌸 {0} Blumenbeete in der Nähe: {1} % schneller", hiveNoFlowers: "🌸 Blumenbeete in der Nähe machen sie schneller",
  hiveRipe: "🍯 Der Honig ist fertig – antippen zum Einsammeln", ownMine: "gehört dir", ownBy: "gehört {0}", ownAll: "gehört allen", someone: "jemand anderem",
  notHere: "Hier nicht möglich.", done: "✓ Fertig", repeatHint: "Felder antippen oder drüberwischen", waiting: "{0} in Arbeit", youHave: "du hast {0}",
  full: "Kein Platz mehr für deine Sachen! Verkauf etwas am Markt 🏪, oder bau ein Lagerhaus 🏚: +500 Platz, egal wo es steht.",
  undo: "↩ Rückgängig",
  fullMoreStore: "Verkauf etwas am Markt 🏪 – oder bau noch ein Lagerhaus 🏚: +{0} Platz.", fullMarket: "🏪 Zum Markt",
  roomInUse: "Jetzt nicht: Deine Sachen brauchen seinen Platz. Verkauf zuerst etwas.", roomUsed: "{0} von {1} Platz belegt",
  roomInfo: "Alles, was du hast, ist hier – egal, wo du bist. Nichts zu tragen, nichts einzulagern.", roomFrom: "Platz: {0}",
  roomMore: "Mehr Platz: ein Lagerhaus 🏚 (12 🪵 + 6 🪨) +{0}, ein Anhänger 🛞 +{1}, das Flugzeug ✈️ +{2} – egal, wo sie stehen.",
  storeRoom: "+{0} Platz für deine Sachen", showThings: "Meine Sachen",
  fullNow: "🎒 Kein Platz mehr ({0}/{1}).",
  fullMore: "Verkauf etwas am Markt 🏪 – oder bau ein Lagerhaus 🏚 (12 🪵 + 6 🪨): +{0} Platz, egal wo es steht.",
  textSize: "🔠 Schriftgröße", textNormal: "normal", textBig: "groß",
  feedback: "💬 Idee oder Problem melden", feedbackTitle: "💬 Ideen und Probleme",
  feedbackHint: "Was gefällt dir, was fehlt, was klappt nicht? Wer die Insel betreibt, liest es.",
  feedbackPh: "Schreib hier …", feedbackSend: "Senden", feedbackThanks: "💬 Danke – ist angekommen!", feedbackFail: "Ging nicht – bitte später noch einmal.",
  numbers: "📊 Zahlen", numbersHint: "Nur Summen über alle Welten – keine Namen. Eine Insel ist ein Spieler in einer Welt.",
  numPlayers: "{0} Spieler", numActive: "{0} haben heute gespielt, {1} diese Woche", numWorlds: "{0} Welten, {1} Inseln",
  numGoals: "Inseln nach erreichten Zielen", numLevels: "Inseln nach Stufe", numStuck: "Wo Inseln stehen geblieben sind (nächstes Ziel)", goalN: "Ziel {0}",
  numTotals: "Insgesamt", numTotalsLine: "🌾 {0} Ernten · 🎣 {1} Fische · 🍳 {2} Gerichte · 📜 {3} Aufträge · 💧 {4}-mal gegossen",
  reports: "💬 Meldungen", reportsNone: "Noch keine Meldungen.", reportFeedback: "Idee/Problem", reportError: "Fehler im Browser", clearReports: "Liste leeren",
  mapRipe: "reif", mapHungry: "hungrig", mapReady: "zum Einsammeln",
  bootTips: "Tipp: Drück auf deine Figur und zieh – sie folgt deinem Finger.|Tipp: Halt den Finger auf etwas – dann erfährst du, was es ist und wem es gehört.|Tipp: „✨ Fertig“ sammelt das nächste Reife für dich ein.|Tipp: Ein Lagerhaus neben den Feldern spart lange Wege.|Tipp: Nachts beißt der seltene 🐡 Nachtfisch.|Tipp: 🌰 Saison-Saat wächst zur Pflanze der Woche.|Tipp: Wisch über viele Felder – die Figur macht eins nach dem anderen.|Tipp: Tipp einen anderen Spieler an, um ihm etwas zu schenken.|Tipp: Blumenbeete rund um einen 🐝 Bienenstock machen den Honig schneller.|Tipp: Schau ab und zu am Strand vorbei – manchmal liegt dort eine Flaschenpost.",
  notEmpty: "Mach es zuerst leer.",
  farFromMarket: "Handeln geht nur am Marktstand 🏪 – lauf erst hin.",
  cantLand: "Hier kannst du nicht landen – flieg über Gras, Sand oder einen Weg.", flying: "Nicht beim Fliegen – erst landen.",
  rocketInfo: "schießt auf fremde Flugzeuge ✈️",
  tooFar: "Zu weit weg – eine Rakete fliegt 10 Felder weit.", noRocket: "Du hast keine Rakete – kauf welche am Markt 🚀",
  hit: "🚀 {0} hat dein Flugzeug getroffen!", shotDown: "💥 {0} hat dein Flugzeug abgeschossen! Du bist mit dem Fallschirm gelandet.",
  load: "{0}/{1} belegt",
  weapons: "Ausrüstung", rodInfo: "am Ufer angeln 🐟", fishInfo: "bringt {0} 🪙", orderLine: "+{0} 🪙 · du hast {1}/{2}", vehicles: "Fahrzeuge", here: "✅ Du bist da.", away: "📍 {0} Felder weg – dort gehen die Knöpfe",
  goThere: "🚶 Hingehen", flyThere: "✈️ Hinfliegen", sellFor: "Verkaufen +{0} 🪙",
  trailerInfo: "+{0} Platz · hinter den Traktor",
  noVehicles: "Noch keine Fahrzeuge. Am Markt kannst du Traktor, Anhänger und Flugzeug kaufen oder bauen.",
  standsAway: "steht {0} Felder entfernt", standsHere: "steht direkt hier", youDrive: "du fährst ihn", youFly: "du fliegst es", behindYou: "hängt hinter deinem Traktor",
  open: "Öffnen", getIn: "🚜 Aufsteigen", getOff: "🚶 Absteigen", hitchOn: "🔗 Ankuppeln", hitchOff: "🛞 Anhänger hier abstellen",
  needTractor: "Steig erst auf deinen Traktor und fahr hierher, dann kannst du ankuppeln.",
  needRod: "Du brauchst eine Angel 🎣 – kauf sie am Markt oder bau sie aus 3 🪵.", noBite: "Nichts hat angebissen…", caught: "Gefangen: {0}", needs: "braucht",
  orders: "Aufträge", deliver: "Liefern", orderDone: "{0} hat {1} geliefert (+{2} 🪙)", youDelivered: "Auftrag erledigt: +{0} 🪙 🎉",
  map: "Karte", mapHint: "Tippe auf eine Stelle, um hinzugehen.", mapFly: "Tippe auf eine Stelle, um hinzufliegen.", emotes: "Grüßen",
  tooManyAnimals: "Du hast schon 12 Tiere.", needFeed: "Du brauchst 🌾 Weizen als Futter.", notReady: "Noch nicht so weit – schau später wieder vorbei.",
  feed: "Füttern", collect: "Einsammeln", follow: "Mitkommen", stay: "Hierbleiben", sellAnimal: "Verkaufen", hungry: "hat Hunger", readyIn: "fertig in {0}", readyNow: "fertig!",
  followsYou: "läuft dir nach", staysHere: "bleibt hier", everyTime: "{0} alle {1}", eats: "frisst", woodsFaster: "🌳 am Wald doppelt so schnell", inWoods: "🌳 am Wald: doppelt so schnell", myAnimals: "Meine Tiere", walksThere: "geht hin", cookTitle: "Küche",
  foodGroup: "Essen", sellAll: "Alles verkaufen", sellAtMarket: "Zum Markt: {0} Sachen verkaufen (+{1} 🪙)", roomGrew: "{0} +{1} Platz – jetzt {2} für deine Sachen",
  sellAllHint: "alle Ernte, aller Fang und alles Essen", level: "Stufe {0}", levelUp: "⭐ Stufe {0}! Gut gemacht!", xpLine: "{0} / {1} Erfahrung",
  rain: "🌧 Es regnet – die Fische beißen besser, und der Regen gießt die Felder.",
  needCan: "Du brauchst eine Gießkanne 🪣 – Markt (20 🪙) oder Werkstatt (2 🔩).", canHint: "🪣 Gießen macht es schneller reif",
  canInfo: "Beete ein Viertel schneller reif", rainStop: "🌤 Der Regen hört auf.", snow: "❄️ Es schneit – die Fische beißen jetzt besser.",
  morning: "☀️ Guten Morgen!", evening: "🌙 Es wird Nacht – die Glühwürmchen kommen raus, und der seltene 🐡 Nachtfisch beißt.",
  goesThere: "läuft hin", drivesThere: "fährt hin", needTractorShort: "erst auf den Traktor steigen",
  vehiclesTapHint: "Tippe ein Fahrzeug auf der Karte an, um einzusteigen. Anhänger und Flugzeug geben deinen Sachen mehr Platz, egal wo sie stehen.",
  goToMarket: "🧭 Zum Markt laufen", atMarket: "Du stehst am Marktstand.",
  notAtMarket: "Handeln geht nur am Marktstand 🏪 in der Inselmitte.",
  goCloser: "Stell dich neben das Lagerhaus, um etwas einzulagern oder rauszuholen.", storeEmpty: "Noch nichts eingelagert.",
  takeOff: "✈️ Abheben", land: "🛬 Landen", planeInfo: "fliegt überallhin · +{0} Platz",
  goldInfo: "aus Golderz auf der Felseninsel – für das Flugzeug",
  rammed: "🚜 Gerammt von {0}: dein(e) {1}!", broken: "💥 Mit dem Traktor kaputt gefahren von {0}: dein(e) {1}!",
  whileAway: "Während du weg warst: {0}", sound: "Ton & Vibration", on: "an", off: "aus",
  goal: "Ziel {0}/{1}", goalDone: "✅ Ziel geschafft!",
  lucky: "✨ Glücksfund!", prize: "✨ Prachtfrucht!", beachFind: "🌊 Angespült:", bottleTitle: "Eine Flaschenpost!",
  bottleSub: "Darin: eine Schatzkarte. Das ✖ zeigt, wo eine Truhe vergraben ist – auf der Karte 🗺 und auf der Insel.", treasureTitle: "Ein Schatz!",
  treasureSub: "Du hast die Truhe ausgegraben.", treasureHint: "✖ Dein Schatz: {0} Felder Richtung {1}", showMap: "🗺 Zeig mir",
  dirs: "Osten|Südosten|Süden|Südwesten|Westen|Nordwesten|Norden|Nordosten", seasonLeft: "noch {0} Tage", seasonLast: "letzter Tag",
  seasonHint: "🌰 Saison-Saat wird jetzt zu: {0}.", combo: "Combo", great: "Super!", claim: "Abholen", reward: "Belohnung",
  levelTitle: "Stufe {0}!", levelSub: "Du wirst immer besser. Hier ist deine Belohnung:",
  goalTitle: "Ziel geschafft!", goalClaim: "🎉 Ziel geschafft: {0} · antippen und {1} abholen",
  dailyTitle: "Tagesgeschenk", dailyDay: "Tag {0}", dailyHint: "Komm jeden Tag wieder: Das Geschenk wird größer. Am 7. Tag gibt es Gold! Ein verpasster Tag kostet nur eine Stufe.",
  dailyOpen: "🎁 Öffnen", dailyGot: "Tag {0} in Folge 🔥", streak: "🔥 {0} Tage in Folge",
  calm: "Weniger Bewegung", music: "Musik & Inselgeräusche", welcomeBack: "Willkommen zurück!", awayFor: "Du warst {0} weg.", awayReady: "Jetzt bereit: {0}",
  harvestAll: "✨ Alles ernten ({0})", letsGo: "Los geht's!", hours: "{0} Std.", minutes: "{0} Min.",
  today: "Heute", tasksTitle: "📅 Aufgaben für heute", taskDone: "Tagesaufgabe geschafft!", tasksAll: "Alle Aufgaben von heute geschafft!",
  tasksAllHint: "Schaffst du alle drei, gibt es {0} dazu. Jeden Tag neue Aufgaben.", tasksNone: "Morgen gibt es neue Aufgaben.",
  wanted: "🔥 heute gefragt", wantedLine: "Heute gefragt (+50 %): {0}", eventLeft: "noch {0}",
  album: "📖 Album", albumHint: "Alles, was du einmal findest, bekommt seinen Platz. Eine volle Seite bringt eine Belohnung.",
  albumNew: "📖 Neu im Album: {0}", albumPage: "Albumseite voll!", endlessHow: "Gezählt seit Beginn: {0} von {1}.",
  remind: "Erinnerungen", remindAsk: "🔔 Soll dein Handy Bescheid sagen, wenn etwas fertig ist? Höchstens einmal am Tag.", remindYes: "🔔 Ja",
  remindOn: "🔔 Erinnerungen an: höchstens eine am Tag, tagsüber – z. B. wenn deine Pflanzen reif sind.",
  remindOff: "🔕 Keine Erinnerungen mehr auf diesem Gerät.", remindDenied: "🔕 Der Browser erlaubt es nicht – erlaube Mitteilungen für diese Seite in seinen Einstellungen.",
  remindFail: "Erinnerungen gehen in diesem Browser gerade nicht.",
  remindIphone: "🔔 Erinnerungen auf dem iPhone: Füge das Spiel erst zum Home-Bildschirm hinzu (Teilen → „Zum Home-Bildschirm“), dann hier einschalten.",
  removed1: "🔨 Abgebaut: +{0}", removedN: "🔨 {0} abgebaut: +{1}",
  badgesTitle: "🏅 Abzeichen", badgesHint: "Tu etwas oft: Bronze, Silber, Gold – jede Stufe bringt eine Belohnung. Tippe ein Abzeichen an, um zu sehen, wie weit du bist.",
  badgeGot: "Neues Abzeichen!", badgesGot: "{0} neue Abzeichen!", badgeAll: "alle drei geschafft", badgeTap: "{0} {1}: {2} von {3} {4} – dann {5}",
  ranksTitle: "🏆 Diese Woche", ranksHint: "Erfahrung in dieser Woche, alle in dieser Welt. Am Montag geht es wieder bei null los.",
  ranksAlone: "Bisher nur du – teile den Code unten, dann könnt ihr euch hier vergleichen.", ranksBest: "Am meisten diese Woche: {0}",
  ranksWait: "…", ranksXp: "{0} EP",
  readyLine: "✨ Fertig", readyHint: "antippen: das Nächste einsammeln",
  giftTooFar: "Geh näher heran, um etwas zu schenken (3 Felder).", theirBagFull: "Dort ist kein Platz mehr – da passt nichts mehr rein.",
  giftTitle: "🎁 {0} etwas schenken", giftHint: "jedes Tippen schenkt eins", giftCoins: "10 Münzen", giftGot: "🎁 {0} hat dir {1} geschenkt!",
  giftSent: "🎁 Du hast {0} geschenkt: {1}", giftNothing: "Du hast noch nichts zum Verschenken.", tickerGift: "🎁 {0} hat {1} etwas geschenkt",
  tabProject: "Bauwerk", projectTitle: "{0} – alle bauen mit", projectsTitle: "🏛️ Bauwerke",
  projectsAllDone: "🎉 Eure Welt hat alles gebaut: den Leuchtturm, die Windmühle und den Hafen. Danke an alle!",
  projectsBuilt: "Steht schon", projectGood: "Fertig hilft es allen: {0}",
  goodLighthouse: "nachts beißen Fische {0} % öfter (und er leuchtet)", goodWindmill: "Brot braucht {0} 🌾 weniger",
  goodHarbor: "Aufträge zahlen {0} % mehr",
  projectStage: "Stufe {0} von {1}: {2}", bringAll: "{0} bringen", projectDone: "🎉 {0} ist fertig!",
  projectStageDone: "{0}: Stufe {1} geschafft!", projectShare: "+{0} 🪙 extra für das, was du gebracht hast", projectThanks: "Danke an alle, die geholfen haben!",
  projectAt: "{0}: Material bringst du zum Markt (Reiter „Bauwerk“).", stageRewardLine: "Belohnung für alle: {0} · +{1} 🪙 für jedes Stück, das du bringst",
  decoHint: "nur zur Freude · Abbauen gibt alles zurück", decoBack: "Zurück", lookTitle: "👕 Dein Aussehen",
  lookShirt: "Hemd", lookHat: "Hut", lookAuto: "wie bisher",
  axeInfo: "+1 🪵 bei jedem Baum", pickaxeInfo: "+1 🪨 bei jedem Felsen", fineRodInfo: "mehr bunte Fische 🐠",
  reconnecting: "📡 Verbindung weg – verbinde neu …", goHome: "🏠 Zurück zum Start", goneHome: "🏠 Zurück am Start.",
  perfectCatch: "✨ Genau richtig!", fishTip: "🎣 Warte auf das ❗ – dann schnell tippen für einen besseren Fang.",
  tabThings: "Sachen", tabAnimals: "Tiere", tabGear: "Ausrüstung", moreRoom: "Mehr Platz", nothingYet: "Noch nichts da.",
  buyAnimals: "Tiere im Markt kaufen", buyGear: "Werkzeug und Fahrzeuge im Markt", store: "Lagerhaus",
  tabOrders: "Aufträge", grpGoods: "🌾 Ernte & Essen", grpMaterial: "🪵 Material", grpOther: "🎒 Sonstiges", grpSeeds: "🌱 Samen",
  grpAnimals: "🐾 Tiere", grpTools: "🔧 Werkzeug", grpVehicles: "🚜 Fahrzeuge", priceEach: "{0} 🪙 je Stück", allFor: "alle +{0} 🪙",
  noOrders: "Gerade keine Aufträge – bald kommen neue.", buyN: "{0} für {1} 🪙", orBuild: "oder bauen: {0}",
  tabSell: "Verkaufen", tabBuy: "Kaufen", allDone: "🎉 Alle Ziele geschafft! Gestalte deine Insel weiter.",
  helpText: `<b>Belohnungen 🎁</b><br>• Jedes Ziel oben bringt eine Belohnung – antippen, wenn es grün leuchtet.<br>• Jede Stufe bringt Münzen (jede 5. auch Gold).<br>• Jeden Tag wartet ein Geschenk; Tage in Folge machen es größer.<br>• Sammelst du schnell hintereinander, gibt es eine Combo – und ab und zu einen ✨ Glücksfund.<br>• „✨ Fertig“ oben links: reife Pflanzen und volle Tiere in der Nähe – antippen, und die Figur sammelt das Nächste ein.<br>• 🔔 Im ☰-Menü kannst du Erinnerungen einschalten: höchstens eine am Tag, tagsüber, wenn etwas reif ist oder dein Geschenk wartet.<br><br><b>Bewegen</b><br>• Auf eine Stelle tippen: die Figur läuft hin.<br>• Den Finger auf etwas halten: was es ist, wofür es gut ist und wem es gehört. Ein feiner farbiger Rand zeigt, wer was gebaut hat.<br>• Auf die Figur drücken und ziehen: sie folgt dem Finger.<br>• Landschaft ziehen = umschauen, zwei Finger = zoomen. 📍 bringt dich zurück.<br><br><b>Sammeln</b> – einfach antippen:<br>• Baum 🌳 → 2 🪵 Holz + 1 Setzling<br>• Felsen → 2 🪨 Stein<br>• Eisenerz (rostbrauner Felsen) → 1 🔩 Eisen + 1 🪨<br>• Golderz (nur auf der Felseninsel) → 1 🥇 Gold + 1 🪨<br>• Reife Pflanze (funkelt) → ernten<br><br><b>Anbauen</b><br>1. Gras antippen → „Beet anlegen“<br>2. Beet antippen → Weizen, Karotten oder Kürbis säen<br>3. Warten: Weizen 4 Min, Karotten 8 Min, Kürbis 15 Min – du siehst sie wachsen. Wenn es funkelt: antippen und ernten. Einen Samen bekommst du immer zurück.<br>4. Mit einer 🪣 Gießkanne (Markt oder Werkstatt) ein wachsendes Beet antippen: Es ist ein Viertel schneller reif. Regen gießt alle Beete von selbst.<br><br><b>Vorrat 🎒 und Platz</b><br>Alles, was du hast, ist an einem Ort – deinem Vorrat (unten „🎒 Vorrat“). Du musst nichts herumtragen, einlagern oder umladen: Du kannst alles überall benutzen und am Markt verkaufen. Platz gibt es für 50 Sachen; jedes Lagerhaus 🏚 (12 🪵 + 6 🪨) gibt +500, ein Anhänger 🛞 +100, das Flugzeug ✈️ +150 – egal, wo sie stehen. Münzen und Fahrzeuge brauchen keinen Platz; 🗑 wirft etwas weg.<br><br><b>Markt 🏪</b><br>Der Markt ist ein Stand in der Inselmitte: Bring deine Waren dorthin, verkauf sie und kauf Samen. In seiner <b>Werkstatt</b> baust du einen 🚜 Traktor (10 🪵 + 5 🔩), einen 🛞 Anhänger (8 🪵 + 4 🔩) und ein ✈️ Flugzeug (20 🪵 + 20 🔩 + 10 🥇).<br><br><b>Fahrzeuge 🚜🛞✈️</b><br>Fahrzeuge stehen irgendwo auf der Karte (gelber Punkt = deins). Tippe dein Fahrzeug an: Knöpfe für Aufsteigen/Abheben/Ankuppeln – die Figur geht von selbst hin.<br><br><b>Tiere 🐔🐑🐄🐖</b><br>Im Markt kaufst du Hühner, Schafe, Kühe und Schweine. Ein neues Tier läuft dir nach; tippe es an → „Hierbleiben“, dann grast es dort (ein Zaun hält es zusammen). Füttere es mit 🌾 Weizen (ein Schwein mit 2 🥕 Karotten): danach gibt es 🥚 Eier, 🧶 Wolle, 🥛 Milch oder 🍄 Trüffel – das Symbol über dem Tier zeigt, wann. Ein Schwein findet am Wald doppelt so schnell Trüffel (3 Bäume oder mehr um es herum). Beim Einsammeln wird es gleich wieder gefüttert, wenn du sein Futter hast.<br><br><b>Küche 🍳</b><br>Bau eine Küche (8 🪨 + 6 🪵 + 1 🔩) und tippe sie an: 🍞 Brot (3 🌾), 🍲 Fischsuppe (2 🐟 + 1 🥕), 🧀 Käse (2 🥛), 🥧 Kürbiskuchen (1 🎃 + 2 🥚 + 2 🌾), 🍰 Honigkuchen (2 🍯 + 1 🥚 + 2 🌾), 🥖 Trüffelbrot (1 🍞 + 1 🍄). Essen bringt viel mehr als die Zutaten.<br><br><b>Bienen 🐝</b><br>Gras antippen → „Bienenstock“ (6 🪵 + 1 🔩). Seine Bienen machen von selbst 2 🍯 Honig (in 12 Minuten); wenn er funkelt, antippen und einsammeln – dann fangen sie wieder an. Jedes Blumenbeet 🌸 (oder Sonnenblume) bis 2 Felder entfernt macht sie 15 % schneller, höchstens vier.<br><br><b>Stufen ⭐ und Wetter 🌧</b><br>Alles, was du tust, bringt Erfahrung: so steigst du Stufe um Stufe (steht neben deinem Namen). Ab und zu regnet es – dann beißen die Fische besser.<br><br><b>Abzeichen 🏅 und diese Woche 🏆</b><br>• Wer etwas oft tut, bekommt ein Abzeichen: Bronze, Silber, Gold – jede Stufe bringt Münzen (Gold auch ein 🥇). Im ☰-Menü siehst du, wie weit du bist; tippe ein Abzeichen an.<br>• „Diese Woche“ im ☰-Menü vergleicht alle in deiner Welt nach der Erfahrung seit Montag – und wer am meisten geerntet, geangelt, gekocht und geliefert hat.<br><br><b>Angeln 🎣</b><br>Mit einer Angel (Markt 25 🪙 oder 3 🪵 in der Werkstatt) tippst du am Ufer aufs Wasser → „Angeln“. Meist beißt ein 🐟 Fisch an, manchmal ein wertvoller 🐠 bunter Fisch – oder ein alter Geldbeutel. Wo gerade geangelt wurde, beißt eine Weile nichts: geh ein Stück weiter.<br><br><b>Strand 🌊 und Schatz 🧭</b><br>Ab und zu spült das Meer etwas an den Strand (Treibholz und eine Muschel im Sand). Tippe es an: Holz, 🐚 Muscheln, eine seltene 🪸 Koralle, Samen – oder eine 🍾 Flaschenpost mit einer Schatzkarte. Dann zeigt ein ✖, wo eine Truhe vergraben ist, auf der Karte und auf der Insel; geh hin und tippe aufs ✖, um sie auszugraben.<br><br><b>Aufträge 📜</b><br>Im Markt stehen drei Aufträge für alle Spieler deiner Welt. Wer die Sachen zuerst bringt, bekommt die Belohnung (etwa doppelt so viel wie beim Verkaufen).<br><br><b>Miteinander 🎁🗼</b><br>• Tippe die Figur eines anderen Spielers an und schenke ihm etwas: 10 Münzen oder ein Stück pro Tippen (höchstens 3 Felder entfernt).<br>• Eure Welt baut gemeinsam: erst einen 🗼 Leuchtturm, dann eine 🌬️ Windmühle, dann einen ⚓ Hafen. Material bringst du zum Markt (Reiter „Bauwerk“). Jede fertige Stufe belohnt alle – und wer geholfen hat, bekommt für jedes Stück Münzen obendrauf.<br>• Was fertig ist, hilft allen für immer: Beim Leuchtturm beißen nachts mehr Fische, die Windmühle macht Brot billiger (2 🌾 statt 3), der Hafen zahlt für Aufträge ein Viertel mehr. Tippe ein Bauwerk an: Es sagt, was es tut.<br>• Die grüne Zeile oben erzählt, was die anderen gerade geschafft haben.<br><br><b>Dekorieren und dein Haus 🌸🏠</b><br>• Tippe Gras → „Dekorieren“: Blumenbeete, eine Bank, eine Laterne (leuchtet nachts), ein Brunnen, eine Hecke.<br>• „Haus bauen“ (20 🪵 + 10 🪨) stellt eine Hütte hin; tippe sie an, um sie zum Häuschen und dann zum Landhaus auszubauen.<br>• Im ☰-Menü wählst du Hemd- und Hutfarbe.<br><br><b>Bessere Werkzeuge und Angeln 🪓🎣</b><br>• Die Werkstatt am Markt baut eine gute Axt (+1 🪵 pro Baum), eine Spitzhacke (+1 🪨 pro Felsen) und eine feine Angel (mehr bunte Fische).<br>• Beim Angeln auf den Schwimmer achten: Erscheint ein ❗, schnell tippen – dann gibt es einen besseren Fang. Wer nicht tippt, bekommt trotzdem einen normalen.<br>• Rezeptketten: Brot + Käse → Belegtes Brot; Fischsuppe + Kürbiskuchen + Belegtes Brot → Festmahl.<br><br><b>Karte 🗺 und Grüßen 👋</b><br>„🗺 Karte“ unten zeigt die ganze Welt mit allen Spielern – antippen, und du gehst (oder fliegst) hin. „😊“ oben rechts lässt eine Sprechblase über deiner Figur erscheinen.<br><br><b>Tag und Nacht</b><br>Ein Tag dauert 24 Minuten. Nachts wird es dunkel, deine Figur trägt eine Laterne, und Glühwürmchen fliegen.<br><br><b>Jahreszeiten 🌸☀️🍂❄️</b><br>Jede Woche hat ihre Jahreszeit (steht in der Zeile unter dem Ziel): andere Farben, im Winter Schnee. 🌰 Saison-Saat (Markt, 8 🪙) wächst zur Pflanze der Jahreszeit: 🍓 Erdbeeren im Frühling, 🌻 Sonnenblumen im Sommer, 🌽 Mais im Herbst, 🥬 Winterkohl im Winter. Nachts beißt der seltene 🐡 Nachtfisch. Ab und zu ist eine Ernte eine ✨ Prachtfrucht mit mehr darin.<br><br><b>Traktor 🚜</b><br>Schneller, und er arbeitet beim Fahren: Reife Pflanzen neben ihm erntet er von selbst. Wählst du eine Aktion für viele Felder (z. B. „Weizen säen“), sät er auf jedes freie Beet, an dem du vorbeifährst; mit „Beet anlegen“ oder „Steinweg“ bearbeitet er den Boden unter sich.<br><br><b>Rammen 💥</b><br>Fahr mit dem Traktor gegen den Zaun, das Tor oder die Vogelscheuche eines anderen (oder antippen → „Rammen“): Ein Zaun geht nach 3 Stößen kaputt, ein Tor nach 4. Schäden heilen von selbst, ein Stoß pro Minute. Der Besitzer bekommt eine Nachricht. Gegen eine <b>Steinmauer</b> (3 🪨 + 1 🔩) kommt kein Traktor an.<br><br><b>Andere Inseln 🌉</b><br>Im Osten liegen eine Felseninsel (viel Eisen, das einzige Gold) und eine Waldinsel. Tippe am Ufer aufs Wasser → „Brücke“ (2 🪵 + 1 🪨 pro Stück) und bau Stück für Stück übers Meer. Brücken darf jeder benutzen.<br><br><b>Flugzeug ✈️</b><br>„Abheben“ (Knopf oben), dann tippst du dein Ziel an: Das Flugzeug fliegt hin – über Wasser, Zäune und Wald – und landet von selbst (daneben, wenn man genau dort nicht landen kann). So kommst du schnell zur Felseninsel. Beim Fliegen kannst du nicht arbeiten.<br><br><b>Raketen 🚀 und Flugabwehr</b><br>Raketen gibt's am Markt (20 Münzen). Tippe das Flugzeug eines anderen an, wenn es höchstens 10 Felder entfernt fliegt: Eine Rakete trifft 3 von 4 Mal, nach 3 Treffern ist das Flugzeug abgeschossen – es ist weg, der Pilot landet am Fallschirm, und was danach keinen Platz mehr hat, ist verloren. Eine <b>Flugabwehr</b> (10 🪨 + 5 🔩, Gras antippen) schießt alle 4 Sekunden auf fremde Flugzeuge im Umkreis von 6 Feldern. Ein beschädigtes Flugzeug repariert sich, ein Treffer pro Minute.<br><br><b>Bauen</b><br>Gras oder Sand antippen: Zaun, Tor, Mauer, Holzboden, Steinweg, Vogelscheuche, Lagerhaus, Flugabwehr. Gebautes antippen → „Abbauen“, das Material bekommst du zurück. Was du gebaut hast, kann nur du ändern.<br><br><b>Garten mit Tor</b><br>Zäune halten andere Spieler fern. Tippe auf ein Zaunstück → „Tor“: durch dein Tor (grüner Knauf) kannst nur du gehen, für andere ist es zu (roter Knauf).<br><br><b>Viele Felder auf einmal</b><br>Eine gewählte Aktion bleibt aktiv (oranger Rahmen unten): tippe weitere Felder an oder wische mit dem Finger über viele auf einmal – die Figur arbeitet sie der Reihe nach ab. Nochmal antippen nimmt ein Feld zurück. Solange das aktiv ist, verschiebst du die Karte mit zwei Fingern. „✓ Fertig“ beendet das.`,
};

const dict = lang === "de" ? de : en;
export function t(key: keyof Dict, ...args: (string | number)[]): string {
  return dict[key].replace(/\{(\d)\}/g, (_, i) => String(args[Number(i)]));
}

const ITEM_NAMES: Record<"de" | "en", Record<ItemId, string>> = {
  en: {
    coins: "Coins", wood: "Wood", stone: "Stone", iron: "Iron", gold: "Gold", tractor: "Tractor", plane: "Plane", trailer: "Trailer", rocket: "Rocket", seeds: "Wheat seeds", carrotSeeds: "Carrot seeds", pumpkinSeeds: "Pumpkin seeds",
    sapling: "Sapling", wheat: "Wheat", carrot: "Carrot", pumpkin: "Pumpkin", rod: "Fishing rod", fish: "Fish", bigFish: "Tropical fish", egg: "Egg", wool: "Wool", milk: "Milk", bread: "Bread", soup: "Fish soup", cheese: "Cheese", cake: "Pumpkin pie",
    axe: "Good axe", pickaxe: "Pickaxe", fineRod: "Fine rod", sandwich: "Sandwich", feast: "Feast",
    can: "Watering can", seasonSeeds: "Season seeds", strawberry: "Strawberries", sunflower: "Sunflower", corn: "Corn", cabbage: "Winter cabbage", nightFish: "Night fish", honey: "Honey", honeyCake: "Honey cake",
    truffle: "Truffle", truffleBread: "Truffle bread", shell: "Shell", coral: "Coral",
    gnome: "Garden gnome", parasol: "Parasol", campfire: "Campfire", fountain: "Fountain",
  },
  de: {
    coins: "Münzen", wood: "Holz", stone: "Stein", iron: "Eisen", gold: "Gold", tractor: "Traktor", plane: "Flugzeug", trailer: "Anhänger", rocket: "Rakete", seeds: "Weizensamen", carrotSeeds: "Karottensamen", pumpkinSeeds: "Kürbissamen",
    sapling: "Setzling", wheat: "Weizen", carrot: "Karotte", pumpkin: "Kürbis", rod: "Angel", fish: "Fisch", bigFish: "Bunter Fisch", egg: "Ei", wool: "Wolle", milk: "Milch", bread: "Brot", soup: "Fischsuppe", cheese: "Käse", cake: "Kürbiskuchen",
    axe: "Gute Axt", pickaxe: "Spitzhacke", fineRod: "Feine Angel", sandwich: "Belegtes Brot", feast: "Festmahl",
    can: "Gießkanne", seasonSeeds: "Saison-Saat", strawberry: "Erdbeeren", sunflower: "Sonnenblume", corn: "Mais", cabbage: "Winterkohl", nightFish: "Nachtfisch", honey: "Honig", honeyCake: "Honigkuchen",
    truffle: "Trüffel", truffleBread: "Trüffelbrot", shell: "Muschel", coral: "Koralle",
    gnome: "Gartenzwerg", parasol: "Sonnenschirm", campfire: "Lagerfeuer", fountain: "Springbrunnen",
  },
};
export const itemName = (id: ItemId) => ITEM_NAMES[lang][id];

const CROP_NAMES: Record<"de" | "en", Record<CropId, string>> = {
  en: { wheat: "Wheat", carrot: "Carrots", pumpkin: "Pumpkin", tree: "The tree", strawberry: "Strawberries", sunflower: "Sunflowers", corn: "Corn", cabbage: "Winter cabbage", honey: "The honey" },
  de: { wheat: "Weizen", carrot: "Karotten", pumpkin: "Kürbis", tree: "Der Baum", strawberry: "Erdbeeren", sunflower: "Sonnenblumen", corn: "Mais", cabbage: "Winterkohl", honey: "Der Honig" },
};
export const cropName = (id: CropId) => CROP_NAMES[lang][id];

const ANIMAL_NAMES: Record<"de" | "en", Record<AnimalKind, string>> = {
  en: { chicken: "Chicken", sheep: "Sheep", cow: "Cow", pig: "Pig" },
  de: { chicken: "Huhn", sheep: "Schaf", cow: "Kuh", pig: "Schwein" },
};
export const animalName = (k: AnimalKind) => ANIMAL_NAMES[lang][k];

const TILE_NAMES = {
  en: ["Grass", "Water", "Rock", "Sand", "Tree", "Field", "Fence", "Wooden floor", "Scarecrow", "Stone path", "Gate", "Iron ore", "Storehouse", "Market", "Stone wall", "Gold ore", "Bridge", "Anti-aircraft gun", "Kitchen", "Building",
    "Flower bed", "Bench", "Lantern", "Well", "Hedge", "Hut", "Cottage", "Manor", "Beehive", "Flotsam", "Garden gnome", "Parasol", "Campfire", "Fountain"],
  de: ["Gras", "Wasser", "Felsen", "Sand", "Baum", "Beet", "Zaun", "Holzboden", "Vogelscheuche", "Steinweg", "Tor", "Eisenerz", "Lagerhaus", "Markt", "Steinmauer", "Golderz", "Brücke", "Flugabwehr", "Küche", "Bauwerk",
    "Blumenbeet", "Bank", "Laterne", "Brunnen", "Hecke", "Hütte", "Häuschen", "Landhaus", "Bienenstock", "Strandgut", "Gartenzwerg", "Sonnenschirm", "Lagerfeuer", "Springbrunnen"],
};
export const tileName = (id: number) => TILE_NAMES[lang][id] ?? "?";

/** "What is this?" (a finger held on the map): what each kind of tile is for, in a few words. */
export const TILE_INFO = {
  en: [
    "till it into a field, plant a tree or build on it", "fish here with a rod 🎣 – a bridge leads across", "break it for stone 🪨",
    "beach – you can build on it", "chop it for wood 🪵 and a sapling", "sow seeds here 🌱", "keeps others out – make a piece into a gate",
    "a floor to walk on", "decoration for your field", "a path to walk on", "only its builder can walk through", "break it for iron 🔩 and stone",
    "keeps up to 500 things – tap it to store or take out", "sell, buy, orders and the workshop", "can't be rammed by tractors",
    "break it for gold 🥇 and stone", "leads over the water – anybody may cross", "fires at other players' planes nearby",
    "cook meals worth more than their parts", "everybody's project: bring things at the market", "pretty flowers – bees love them", "a place to sit",
    "lights up the night", "decoration", "a green hedge", "a hut – it can grow into a cottage", "a cottage – it can grow into a manor", "the biggest house there is",
    "its bees make honey 🍯 – flower beds nearby make them quicker",
    "washed up by the sea – tap it to see what it is (sometimes a message in a bottle!)",
    "keeps watch over your garden", "a shady spot", "warm light at night", "splashing water, only from the boat",
  ],
  de: [
    "hier kannst du ein Beet anlegen, einen Baum pflanzen oder bauen", "hier angelst du mit der Angel 🎣 – eine Brücke führt hinüber", "abbauen gibt Stein 🪨",
    "Strand – hier kannst du bauen", "fällen gibt Holz 🪵 und einen Setzling", "hier säst du Samen 🌱", "hält andere fern – ein Stück davon kann ein Tor werden",
    "ein Boden zum Drüberlaufen", "Schmuck für dein Feld", "ein Weg zum Drüberlaufen", "nur wer es gebaut hat, kann hindurchgehen", "abbauen gibt Eisen 🔩 und Stein",
    "fasst bis zu 500 Sachen – antippen zum Einlagern oder Rausholen", "verkaufen, kaufen, Aufträge und die Werkstatt", "Traktoren können sie nicht rammen",
    "abbauen gibt Gold 🥇 und Stein", "führt übers Wasser – alle dürfen hinüber", "schießt auf fremde Flugzeuge in der Nähe",
    "hier kochst du Gerichte, die mehr wert sind als ihre Zutaten", "das Projekt aller: am Markt Sachen dafür abgeben", "bunte Blumen – Bienen lieben sie", "ein Platz zum Sitzen",
    "leuchtet in der Nacht", "Schmuck", "eine grüne Hecke", "eine Hütte – sie kann zum Häuschen wachsen", "ein Häuschen – es kann zum Landhaus wachsen", "das größte Haus, das es gibt",
    "seine Bienen machen Honig 🍯 – Blumenbeete in der Nähe machen sie schneller",
    "vom Meer angespült – antippen, dann siehst du, was es ist (manchmal eine Flaschenpost!)",
    "passt auf deinen Garten auf", "ein schattiges Plätzchen", "warmes Licht in der Nacht", "plätscherndes Wasser, nur vom Boot",
  ],
};
export const tileInfo = (id: number) => TILE_INFO[lang][id] ?? "";

const ACTION_NAMES: Record<"de" | "en", Record<string, string>> = {
  en: {
    till: "Make a field", untill: "Remove field", plantTree: "Plant a tree", "sow:wheat": "Sow wheat", "sow:carrot": "Sow carrots",
    "sow:pumpkin": "Sow pumpkin", "sow:season": "Sow season seeds", water: "Water", "build:fence": "Fence", "build:gate": "Gate", "build:floor": "Wooden floor", "build:path": "Stone path",
    "build:scarecrow": "Scarecrow", remove: "Take down", chop: "Chop", mine: "Mine", mineOre: "Mine ore", harvest: "Harvest",
    mineGold: "Mine gold", "build:wall": "Stone wall", "build:store": "Storehouse", "build:bridge": "Bridge", "build:flak": "Anti-aircraft gun", ram: "Ram 💥", fish: "Fish", "build:kitchen": "Kitchen",
    "build:flowers": "Flower bed", "build:bench": "Bench", "build:lantern": "Lantern", "build:well": "Well", "build:hedge": "Hedge",
    "build:house": "Build a house", "build:house2": "Enlarge: cottage", "build:house3": "Enlarge: manor", deco: "Decorate",
    "build:hive": "Beehive", "build:gnome": "Garden gnome", "build:parasol": "Parasol", "build:campfire": "Campfire", "build:fountain": "Fountain", beach: "Pick up", dig: "Dig for the treasure",
  },
  de: {
    till: "Beet anlegen", untill: "Beet entfernen", plantTree: "Baum pflanzen", "sow:wheat": "Weizen säen", "sow:carrot": "Karotten säen",
    "sow:pumpkin": "Kürbis säen", "sow:season": "Saison-Saat säen", water: "Gießen", "build:fence": "Zaun", "build:gate": "Tor", "build:floor": "Holzboden", "build:path": "Steinweg",
    "build:scarecrow": "Vogelscheuche", remove: "Abbauen", chop: "Fällen", mine: "Abbauen", mineOre: "Erz abbauen", harvest: "Ernten",
    mineGold: "Gold abbauen", "build:wall": "Steinmauer", "build:store": "Lagerhaus", "build:bridge": "Brücke", "build:flak": "Flugabwehr", ram: "Rammen 💥", fish: "Angeln", "build:kitchen": "Küche",
    "build:flowers": "Blumenbeet", "build:bench": "Bank", "build:lantern": "Laterne", "build:well": "Brunnen", "build:hedge": "Hecke",
    "build:house": "Haus bauen", "build:house2": "Ausbauen: Häuschen", "build:house3": "Ausbauen: Landhaus", deco: "Dekorieren",
    "build:hive": "Bienenstock", "build:gnome": "Gartenzwerg", "build:parasol": "Sonnenschirm", "build:campfire": "Lagerfeuer", "build:fountain": "Springbrunnen", beach: "Aufheben", dig: "Schatz ausgraben",
  },
};
export const actionName = (id: string) => ACTION_NAMES[lang][id] ?? id;

/** Step-by-step goals; each is done when a server-side counter (stats) reaches 1. */
export const GOALS: { stat: string; title: string; how: string }[] = lang === "de" ? [
  { stat: "chop", title: "Fälle einen Baum 🌳", how: "Tippe auf einen Baum. Deine Figur läuft hin und fällt ihn: 2 🪵 Holz + 1 Setzling." },
  { stat: "mine", title: "Baue einen Felsen ab 🪨", how: "Tippe auf einen grauen Felsen: 2 🪨 Stein." },
  { stat: "till", title: "Lege ein Beet an", how: "Tippe auf Gras und wähle unten „Beet anlegen“." },
  { stat: "sow:wheat", title: "Säe Weizen 🌱", how: "Tippe auf das braune Beet und wähle „Weizen säen“. Du hast 3 Weizensamen." },
  { stat: "harvest", title: "Ernte den Weizen 🌾", how: "Dein erster Weizen ist schon nach einer halben Minute reif (später braucht Weizen 4 Minuten). Wenn er golden ist und funkelt: antippen. Du bekommst 4 🌾 und einen Samen zurück." },
  { stat: "sell", title: "Verkaufe im Markt 🪙", how: "Lauf zum Marktstand 🏪 in der Inselmitte (antippen), dann Weizen, Holz oder Stein verkaufen." },
  { stat: "buy:carrotSeeds", title: "Kaufe Karottensamen 🥕", how: "Im Markt für 6 🪙. Karotten wachsen 8 Minuten und bringen mehr Münzen als Weizen." },
  { stat: "build:fence", title: "Baue einen Zaun", how: "Tippe auf Gras und wähle „Zaun“ (1 🪵). Die Auswahl bleibt aktiv: wische gleich über weitere Felder, dann „✓ Fertig“." },
  { stat: "build:gate", title: "Baue ein Tor in deinen Zaun 🚪", how: "Tippe auf ein Zaunstück und wähle „Tor“ (1 🪵). Nur du kannst hindurchgehen – so wird dein Garten privat." },
  { stat: "plantTree", title: "Pflanze einen Baum 🌳", how: "Tippe auf Gras und wähle „Baum pflanzen“. Aus dem Setzling wächst in 5 Minuten ein neuer Baum." },
  { stat: "mineOre", title: "Baue Eisenerz ab 🔩", how: "Suche zwischen den Felsen die rostbraunen mit Erzbrocken und tippe sie an: 1 🔩 Eisen + 1 🪨 Stein." },
  { stat: "order", title: "Erfülle einen Auftrag 📜", how: "Im 🏪 Markt stehen oben drei Aufträge. Bring die Sachen hin und tippe „Liefern“ – das bringt viel mehr als normales Verkaufen." },
  { stat: "fish", title: "Fang einen Fisch 🐟", how: "Kauf eine Angel 🎣 im Markt (25 🪙) oder bau sie in der Werkstatt aus 3 🪵. Dann am Ufer aufs Wasser tippen → „Angeln“." },
  { stat: "buy:chicken", title: "Kauf ein Huhn 🐔", how: "Im 🏪 Markt unter „Tiere“ (40 🪙). Es läuft dir nach: bring es nach Hause, tippe es an → „Hierbleiben“." },
  { stat: "collect", title: "Sammle ein Ei 🥚", how: "Tippe dein Huhn an → „Füttern“ (1 🌾). Nach 1½ Minuten zeigt es ein 🥚 – antippen → „Einsammeln“." },
  { stat: "build:kitchen", title: "Bau eine Küche 🍳", how: "Tippe auf Gras → „Küche“ (8 🪨 + 6 🪵 + 1 🔩)." },
  { stat: "cook", title: "Koch etwas 🍞", how: "Tippe deine Küche an: aus 3 🌾 wird ein 🍞 Brot, aus Fisch und Karotte eine 🍲 Suppe – Essen bringt viel mehr als die Zutaten." },
  { stat: "tractor", title: "Hol dir einen Traktor 🚜", how: "Im 🏪 Markt unter „Werkstatt“: bauen aus 10 🪵 + 5 🔩 oder kaufen für 150 🪙. Damit fährst du schneller, und er erntet und sät beim Drüberfahren." },
  { stat: "build:store", title: "Bau ein Lagerhaus 🏚", how: "Mehr Platz für deine Sachen: Tippe auf Gras und wähle „Lagerhaus“ (12 🪵 + 6 🪨). Es gibt +500 Platz – egal, wo du gerade bist." },
  { stat: "trailer", title: "Hol dir einen Anhänger 🛞", how: "Im 🏪 Markt unter „Fahrzeuge“: bauen aus 8 🪵 + 4 🔩 oder kaufen. Er gibt +100 Platz, und dein Traktor zieht ihn." },
  { stat: "build:bridge", title: "Bau eine Brücke 🌉", how: "Im Osten liegen zwei Inseln. Tippe am Ufer aufs Wasser → „Brücke“ und bau Stück für Stück hinüber." },
  { stat: "mineGold", title: "Finde Gold 🥇", how: "Auf der Felseninsel gibt es Golderz (goldene Brocken im Fels). Antippen zum Abbauen." },
  { stat: "plane", title: "Bau ein Flugzeug ✈️", how: "In der Werkstatt am Markt: 20 🪵 + 20 🔩 + 10 🥇. Dann oben „Abheben“." },
] : [
  { stat: "chop", title: "Chop a tree 🌳", how: "Tap a tree. Your figure walks there and chops it: 2 🪵 wood + 1 sapling." },
  { stat: "mine", title: "Mine a rock 🪨", how: "Tap a grey rock: 2 🪨 stone." },
  { stat: "till", title: "Make a field", how: "Tap grass and choose „Make a field“ at the bottom." },
  { stat: "sow:wheat", title: "Sow wheat 🌱", how: "Tap the brown field and choose „Sow wheat“. You have 3 wheat seeds." },
  { stat: "harvest", title: "Harvest the wheat 🌾", how: "Your first wheat is ripe in half a minute (later, wheat takes 4 minutes). When it is golden and sparkles, tap it. You get 4 🌾 and a seed back." },
  { stat: "sell", title: "Sell at the market 🪙", how: "Walk to the market stall 🏪 in the middle of the island (tap it), then sell wheat, wood or stone." },
  { stat: "buy:carrotSeeds", title: "Buy carrot seeds 🥕", how: "At the market for 6 🪙. Carrots take 8 minutes and earn more coins than wheat." },
  { stat: "build:fence", title: "Build a fence", how: "Tap grass and choose „Fence“ (1 🪵). It stays selected: swipe over more tiles right away, then „✓ Done“." },
  { stat: "build:gate", title: "Put a gate in your fence 🚪", how: "Tap a piece of fence and choose „Gate“ (1 🪵). Only you can walk through – your garden becomes private." },
  { stat: "plantTree", title: "Plant a tree 🌳", how: "Tap grass and choose „Plant a tree“. The sapling grows into a new tree in 5 minutes." },
  { stat: "mineOre", title: "Mine iron ore 🔩", how: "Among the rocks, look for the rust-brown ones with ore lumps and tap them: 1 🔩 iron + 1 🪨 stone." },
  { stat: "order", title: "Fill an order 📜", how: "The 🏪 market shows three orders at the top. Bring the things and tap „Deliver“ – it pays much more than selling." },
  { stat: "fish", title: "Catch a fish 🐟", how: "Buy a fishing rod 🎣 at the market (25 🪙) or build it in the workshop from 3 🪵. Then tap water at the shore → „Fish“." },
  { stat: "buy:chicken", title: "Buy a chicken 🐔", how: "At the 🏪 market under „Animals“ (40 🪙). It follows you: take it home, tap it → „Stay here“." },
  { stat: "collect", title: "Collect an egg 🥚", how: "Tap your chicken → „Feed“ (1 🌾). After 1½ minutes it shows an 🥚 – tap it → „Collect“." },
  { stat: "build:kitchen", title: "Build a kitchen 🍳", how: "Tap grass → „Kitchen“ (8 🪨 + 6 🪵 + 1 🔩)." },
  { stat: "cook", title: "Cook something 🍞", how: "Tap your kitchen: 3 🌾 make a 🍞 bread, fish and a carrot a 🍲 soup – food earns much more than what goes into it." },
  { stat: "tractor", title: "Get a tractor 🚜", how: "In the 🏪 market under „Workshop“: build it from 10 🪵 + 5 🔩 or buy it for 150 🪙. You drive faster, and it harvests and sows as you drive over fields." },
  { stat: "build:store", title: "Build a storehouse 🏚", how: "More room for your things: tap grass and choose „Storehouse“ (12 🪵 + 6 🪨). It adds 500 room – wherever you are." },
  { stat: "trailer", title: "Get a trailer 🛞", how: "At the 🏪 market under „Vehicles“: build it from 8 🪵 + 4 🔩 or buy it. It adds 100 room, and your tractor pulls it." },
  { stat: "build:bridge", title: "Build a bridge 🌉", how: "There are two islands in the east. Tap water at the shore → „Bridge“ and build across piece by piece." },
  { stat: "mineGold", title: "Find gold 🥇", how: "The rocky island has gold ore (golden lumps in the rock). Tap it to mine." },
  { stat: "plane", title: "Build a plane ✈️", how: "In the workshop at the market: 20 🪵 + 20 🔩 + 10 🥇. Then „Take off“ at the top." },
];

/** Translates a server error code (e.g. "nameTaken"); other messages are shown as they are. */
export const tr = (msg: string) => (Object.hasOwn(dict, msg) ? t(msg as keyof Dict) : msg);

/** What a counter means, for daily tasks and the goals after the fixed ones ({0}: how many). */
const STAT_TEXT: Record<"de" | "en", Record<string, string>> = {
  en: {
    chop: "Chop {0} trees", mine: "Mine {0} rocks", mineOre: "Mine {0} iron ore", harvest: "Harvest {0} times", till: "Make {0} fields",
    "sow:wheat": "Sow wheat {0} times", "sow:carrot": "Sow carrots {0} times", "sow:pumpkin": "Sow pumpkins {0} times",
    plantTree: "Plant {0} trees", sell: "Sell {0} things", fish: "Catch {0} fish", order: "Deliver {0} orders",
    collect: "Collect from animals {0} times", cook: "Cook {0} dishes", water: "Water {0} fields",
    beach: "Pick up {0} things on the beach", treasure: "Dig up {0} treasures",
  },
  de: {
    chop: "Fälle {0} Bäume", mine: "Baue {0} Felsen ab", mineOre: "Baue {0}× Eisenerz ab", harvest: "Ernte {0}-mal", till: "Lege {0} Beete an",
    "sow:wheat": "Säe {0}-mal Weizen", "sow:carrot": "Säe {0}-mal Karotten", "sow:pumpkin": "Säe {0}-mal Kürbis",
    plantTree: "Pflanze {0} Bäume", sell: "Verkaufe {0} Sachen", fish: "Fange {0} Fische", order: "Liefere {0} Aufträge",
    collect: "Sammle {0}-mal bei Tieren ein", cook: "Koche {0} Gerichte", water: "Gieße {0} Beete",
    beach: "Sammle {0}-mal Strandgut", treasure: "Grabe {0} Schätze aus",
  },
};
export const statText = (stat: string, n: number) => (STAT_TEXT[lang][stat] ?? `${stat} ×{0}`).replace("{0}", String(n));

/** The small events (name, what they do). */
const EVENT_TEXT: Record<"de" | "en", Record<EventKind, [string, string]>> = {
  en: {
    harvestFest: ["🎉 Harvest festival", "one more of the crop at every harvest"],
    fishSwarm: ["🐟 A swarm at the shore", "fish bite much better"],
    luckyHour: ["🍀 Lucky hour", "lucky finds three times as often"],
  },
  de: {
    harvestFest: ["🎉 Erntefest", "bei jeder Ernte eins mehr"],
    fishSwarm: ["🐟 Fischschwarm am Ufer", "die Fische beißen viel besser"],
    luckyHour: ["🍀 Glücksstunde", "dreimal so viele Glücksfunde"],
  },
};
export const eventText = (k: EventKind) => EVENT_TEXT[lang][k];

const PAGE_NAMES: Record<"de" | "en", Record<string, string>> = {
  en: { ground: "Ground", field: "Field", water: "Water", farm: "Farm animals", kitchen: "Kitchen", year: "The year", woods: "In the woods", beach: "On the beach" },
  de: { ground: "Boden", field: "Feld", water: "Wasser", farm: "Hoftiere", kitchen: "Küche", year: "Das Jahr", woods: "Im Wald", beach: "Am Strand" },
};
export const pageName = (id: string) => PAGE_NAMES[lang][id] ?? id;

/** Badge names and what they count (plural, after a number). */
const BADGE_TEXT: Record<"de" | "en", Record<BadgeId, [string, string]>> = {
  en: {
    farmer: ["Harvest", "harvests"], lumberjack: ["Wood", "trees felled"], miner: ["Stone", "rocks broken"], angler: ["Fishing", "fish caught"],
    cook: ["Cooking", "dishes cooked"], trader: ["Orders", "orders delivered"], builder: ["Building", "things built"],
    keeper: ["Animals", "things collected from animals"], gardener: ["Watering", "fields watered"], friend: ["Presents", "presents given"],
    lucky: ["Luck", "lucky finds"], pilot: ["Flying", "flights"],
  },
  de: {
    farmer: ["Ernte", "Ernten"], lumberjack: ["Holz", "gefällte Bäume"], miner: ["Gestein", "abgebaute Felsen"], angler: ["Angeln", "gefangene Fische"],
    cook: ["Kochen", "gekochte Gerichte"], trader: ["Aufträge", "erledigte Aufträge"], builder: ["Bauen", "gebaute Sachen"],
    keeper: ["Tiere", "Sachen von Tieren"], gardener: ["Gießen", "gegossene Beete"], friend: ["Schenken", "Geschenke"],
    lucky: ["Glück", "Glücksfunde"], pilot: ["Fliegen", "Flüge"],
  },
};
export const badgeName = (id: string) => BADGE_TEXT[lang][id as BadgeId]?.[0] ?? id;
export const badgeWhat = (id: string) => BADGE_TEXT[lang][id as BadgeId]?.[1] ?? "";

const SEASON_NAMES: Record<"de" | "en", Record<Season, string>> = {
  en: { spring: "Spring", summer: "Summer", autumn: "Autumn", winter: "Winter" },
  de: { spring: "Frühling", summer: "Sommer", autumn: "Herbst", winter: "Winter" },
};
export const seasonName = (s: Season) => SEASON_NAMES[lang][s];

/** The world projects (with the article: „The windmill is finished“) and their stages. */
const PROJECT_NAMES: Record<"de" | "en", Record<ProjectId, string>> = {
  en: { lighthouse: "The lighthouse", windmill: "The windmill", harbor: "The harbor" },
  de: { lighthouse: "Der Leuchtturm", windmill: "Die Windmühle", harbor: "Der Hafen" },
};
export const projectName = (id: ProjectId) => PROJECT_NAMES[lang][id];
const STAGE_NAMES: Record<"de" | "en", Record<ProjectId, string[]>> = {
  en: { lighthouse: ["Foundation", "Tower", "Lamp"], windmill: ["Base", "Sails", "First milling"], harbor: ["Pier", "Crane and boat", "Opening feast"] },
  de: { lighthouse: ["Fundament", "Turm", "Leuchtfeuer"], windmill: ["Sockel", "Flügel", "Erstes Mahlen"], harbor: ["Steg", "Kran und Boot", "Eröffnungsfest"] },
};
export const stageName = (id: ProjectId, k: number) => STAGE_NAMES[lang][id][k] ?? "";
/** What a finished building does for everybody, in words (with its numbers from shared). */
export function projectGood(id: ProjectId) {
  return id === "lighthouse" ? t("goodLighthouse", Math.round(LIGHTHOUSE_NIGHT_FISH * 100))
    : id === "windmill" ? t("goodWindmill", MILL_WHEAT_SAVE) : t("goodHarbor", Math.round(HARBOR_ORDER_BONUS * 100));
}

/** A line for the world ticker: {0} who, {1} what (a level, an item, a page, a stage). */
const NEWS_TEXT: Record<"de" | "en", Record<NewsKind, string>> = {
  en: {
    level: "⭐ {0} reached level {1}", vehicle: "{1} {0} got a new vehicle", rareFish: "{1} {0} caught a rare fish",
    lucky: "🥇 {0} found gold by luck", page: "📖 {0} filled the album page „{1}“", tasks: "🏆 {0} did all of today's tasks",
    gift: "🎁 {0} gave a present", project: "{2}: stage {1} is done – everybody gets a reward!",
    projectDone: "{2} is finished – thanks, everybody!", badge: "🥇 {0} earned the gold badge „{1}“",
    treasure: "🧭 {0} dug up a treasure chest!", deco: "{1} {0} got something rare from the boat", pet: "{1} {0} has a new companion", offer: "📌 {0} offers {1} on the island board",
    visit: "⛵ Today's wish is fulfilled – everybody who helped gets a present!",
  },
  de: {
    level: "⭐ {0} hat Stufe {1} erreicht", vehicle: "{1} {0} hat ein neues Fahrzeug", rareFish: "{1} {0} hat einen seltenen Fisch gefangen",
    lucky: "🥇 {0} hat Gold gefunden", page: "📖 {0} hat die Albumseite „{1}“ voll", tasks: "🏆 {0} hat alle Tagesaufgaben geschafft",
    gift: "🎁 {0} hat etwas verschenkt", project: "{2}: Stufe {1} ist fertig – alle bekommen eine Belohnung!",
    projectDone: "{2} ist fertig – danke an alle!", badge: "🥇 {0} hat das goldene Abzeichen „{1}“",
    treasure: "🧭 {0} hat eine Schatztruhe ausgegraben!", deco: "{1} {0} hat etwas Seltenes vom Boot", pet: "{1} {0} hat jetzt einen Begleiter", offer: "📌 {0} bietet {1} am Inselbrett an",
    visit: "⛵ Der Wunsch von heute ist erfüllt – alle Helfenden bekommen ein Geschenk!",
  },
};
export function newsText(k: NewsKind, name: string, v?: string | number, p: ProjectId = "lighthouse"): string {
  const what = k === "page" ? pageName(String(v)) : k === "badge" ? badgeName(String(v)) : k === "vehicle" ? (ITEM_ICONS[String(v)] ?? "🚜") : k === "deco" ? ITEMS[v as ItemId]?.icon ?? "⛵" : k === "pet" ? PET_ICONS[v as PetId] ?? "🐾" : k === "offer" ? ITEMS[v as ItemId]?.icon ?? "📦"
    : k === "rareFish" ? (v === "nightFish" ? "🐡" : "🐠") : String(v ?? "");
  return NEWS_TEXT[lang][k].replace("{0}", name).replace("{1}", what).replace("{2}", `${PROJECT_BY_ID[p]?.icon ?? ""} ${projectName(p)}`);
}
const ITEM_ICONS: Record<string, string> = { tractor: "🚜", trailer: "🛞", plane: "✈️" };
