# Working notes for AI-assisted development

"Die Insel" (repo: MPgame): a cozy 2D multiplayer island game for the browser and Android (PWA). The owner writes
in German (sometimes English): answer in the language of their latest message. The game UI is German and English;
code, comments, commit messages and these docs are English.

Start with [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) (code map + "how to add …" recipes), then
[docs/GAMEPLAY.md](docs/GAMEPLAY.md) (features) and [docs/OPERATIONS.md](docs/OPERATIONS.md) (server, backups).
What to build next and why: [docs/GAME_QUALITY.md](docs/GAME_QUALITY.md) (German; rounds at the end, tick items off).

## Commands

```bash
npm install
npm run check          # typecheck + unit tests + build — run before every commit
npm run test:e2e       # real server + protocol clients + phone-sized browser (needs `npm run build` first)
npm run test:e2e -- farm dop   # only some scenarios; E2E_LOG=1 shows the server's output
npm run dev:server & npm run dev:client   # local play: http://localhost:5173
```

## Deployment — pushing means going live

The live server follows the branch `main` (`deploy/update.sh`, every 5 minutes) and rebuilds when it changed. Work
happens on `claude/ecstatic-faraday-38yog8`; push the same commits to both (`git push origin HEAD` and
`git push origin HEAD:main`, the owner agreed to this), so the two branches stay identical. Everything pushed to
`main` is live within minutes: run `npm run check` (and the e2e tests for gameplay changes) before pushing. The owner
can update at once on the server with `cd /opt/MPgame && sudo deploy/update.sh`.

## Rules

- Never ask for or accept the server's root password, SSH keys or `.env` contents (`AUTH_SECRET`); don't put
  personal data (e-mail, names, server address, domain) into the repository or external requests. The repo is public.
- **Old saves must keep working.** Players' worlds are JSON files; when the format changes, raise `SAVE_VERSION`
  (`server/src/store.ts`) and convert in `migrate` (`server/src/manager.ts`). New optional fields need no version.
- **The server decides.** Rules live in `shared/` (used by both sides); the server checks every request (reach,
  cost, room, ownership). The client only shows and asks.
- Content is data: items, crops, buildings, animals, recipes, goals, rewards are tables in `shared/src/`.
- Every text in both languages in `client/src/i18n.ts` (the German dictionary is typed from the English one).
  Goal texts and `GOALS` in `shared/src/progress.ts` must stay in the same order (a test checks it).
- Pictures and sounds are made in code (`tiles.ts`, `figure.ts`, `animals.ts`, `sfx.ts`) — no asset files; this
  keeps the game original and small. Don't copy art, names or designs from existing games.
- Phone first: test layouts at 390×800 with touch (the e2e browser tests do); one-tap flows over menus.
- Comments explain *why* and what a thing is for, in plain words; keep the existing style.

## Pitfalls seen before

- Browser tests: a new player gets the daily-gift card over everything — close it (`closeCards`) or mark the gift
  as opened in the save (`stats.dailyDay = dayNow()`), and set `lvlPaid` high to avoid level-up cards.
- `window.__sfx` must be initialised (`[]`) by the test before sounds are recorded.
- Tests prepare worlds by editing the save file while the server is stopped (`editSave` in `tests/e2e/lib.mjs`).
  Generated islands are random: clear the area a test uses so paths aren't blocked by a tree or rock.
- Path-finding never cuts corners: a gate with a solid tile in front of it is unreachable.
- `GROW_SCALE=0.1` (server env) makes crops grow ten times faster in tests.
- The camera only follows the figure loosely while tapping; tests tap via `window.__toScreen(worldX, worldY)`.
