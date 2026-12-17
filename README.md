# Die Insel (MPgame)

A cozy 2D multiplayer island game for small private worlds (2–8 players each): gather, farm, keep animals, cook,
build, fly — in a phone or PC browser, installable as an app. UI in German or English (by browser language).

## Run it

```bash
npm install
npm run dev:server     # game server on :3000
npm run dev:client     # client on http://localhost:5173 (proxies to :3000)
```

Or one process: `npm run build && npm start`, then open http://localhost:3000.

Open two browser tabs, log in with different names, create a world in one, and join with its code in the other.
Controls (touch or mouse): tap a spot to walk there (the server walks the figure along a path, so network delay
cannot make it overshoot), press on the figure and drag to steer,
drag the landscape to look around (📍 recenters), pinch with two fingers (or mouse wheel) to zoom, out to the whole island. Tap a tile: trees, rocks and ripe crops are done at once, for anything
else a bar shows what can be done there; the figure walks into reach first. Keyboard: WASD / arrows. UI is German or English, by browser language.

## Checks

| Command | What it does |
|---|---|
| `npm run typecheck` | TypeScript in all three packages |
| `npm test` | unit tests (`tests/*.test.ts`): rules, rewards, path-finding, sounds, tile pictures, backups |
| `npm run build` | builds the client into `client/dist` |
| `npm run test:e2e` | end-to-end tests (`tests/e2e/`): a real server, protocol clients and a browser (needs a build; the browser part needs Playwright) |
| `npm run check` | typecheck + unit tests + build |

GitHub runs all of them on every push (`.github/workflows/ci.yml`).

## Documentation

| | |
|---|---|
| [docs/GAMEPLAY.md](docs/GAMEPLAY.md) | every feature, and where it lives in the code |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | how the code fits together; how to add items, animals, recipes, goals, messages |
| [docs/OPERATIONS.md](docs/OPERATIONS.md) | server, updates, backups and restore, accounts, save format |
| [docs/GAME_QUALITY.md](docs/GAME_QUALITY.md) | what makes a game really good, and the plan for this one (German) |
| [docs/IDEAS.md](docs/IDEAS.md) | ideas and plans for later |
| [CHANGELOG.md](CHANGELOG.md) | what changed, version by version |
| [CLAUDE.md](CLAUDE.md) | working notes for AI-assisted development (conventions, commands, pitfalls) |

## License

MIT, see [LICENSE](LICENSE). Pictures and sounds are made in code, so the license covers them too.
