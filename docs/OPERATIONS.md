# Operations: running the server

How the live server is set up, updated and backed up. (Secrets such as `AUTH_SECRET` live only in `.env` on the
server and never in git.)

## Accounts and admin

Players register with a name and a password (at least 4 characters). On first start the server creates the
account **admin** with password **admin**; the first login with it must choose a new password before anything else.
Admins get a "🛠 Admin" button in the lobby: list and delete worlds (one or all), enter any world, list players,
set a player's password, make/remove admins, delete players (their worlds stay), and read "💬 Reports": ideas and
problems players sent from the ☰ menu (with their name) and errors from their browsers (without a name). They are
kept in `reports.json` next to `users.json` (the newest 300; "Clear the list" empties it). After 10 wrong logins from
one address, logging in is blocked there for 10 minutes; at most 20 new accounts can be made from one address an
hour. A game connection may send 50 messages a second (200 at once); one that keeps flooding is closed
(`server/src/limit.ts`). Normal play never comes near these limits.

## Reminders (push notifications)

Players can switch on "🔔 Reminders" in the ☰ menu, per device (the browser asks for permission). The server then
sends at most one a day, between 9 and 20 o'clock on the player's clock, never while they play or within 3 hours
after, and no more after two weeks away (`server/src/push.ts`). What it says: ripe crops, animals with something to
collect, or the waiting daily gift. Messages go through the browsers' push services (Google, Mozilla, Apple), so the
server needs normal outgoing internet access; nothing else needs setting up. On first start it makes a key pair and
keeps it with the devices in `push.json` next to `users.json` (no e-mail, no phone number). Losing that file only
means players switch reminders on again. Optional in `.env`: `PUSH_CONTACT` (`mailto:…` or `https://…`), the
contact the push services see; without it the game's own https address is used. On an iPhone reminders work only
when the game was added to the home screen (iOS 16.4 or newer).

## Install as an app

The game is a Progressive Web App (`client/public/manifest.webmanifest`, `sw.js`, icons). Over HTTPS, Android/Chrome
shows an "Install as app" button on the login and lobby screens (or use the browser menu → "Install app" /
"Add to Home screen"). It then starts full screen from its own icon, without the browser bar. The service worker
caches nothing, so updates appear at once; it only shows a "no connection" page when offline.

## Deploy on your own server (VPS with Docker)

1. Rent a small Linux VPS (Ubuntu 24.04). Point a DNS **A record** of your (sub)domain to its IP address.
2. On the server: `curl -fsSL https://get.docker.com | sh`
3. `git clone https://github.com/HolgerBuick/MPgame && cd MPgame` (the live branch is `main`)
4. `cp .env.example .env`, then edit it: set `DOMAIN` and `AUTH_SECRET` (`openssl rand -hex 32`).
5. `docker compose up -d --build`. Caddy gets the HTTPS certificate automatically; open `https://<DOMAIN>`.

Update later: `git pull && docker compose up -d --build`. Worlds live in the `worlds` Docker volume.
Open only ports 22, 80 and 443 in the VPS firewall.

## Automatic updates on the server

One-time, on the server: `cd /opt/MPgame && git pull && bash deploy/install-autoupdate.sh`.
From then on the server checks every 5 minutes for new commits on `main` and rebuilds only if something changed
(`deploy/update.sh`, log: `/var/log/mpgame-update.log`). A server that was set up on another branch switches to
`main` by itself. To follow another branch, put `MPGAME_BRANCH=<branch>` in front of the command in the crontab.
If a build fails, the running version stays up and the next run tries again (`.git/mpgame-built` remembers what
was built last).
Run an update immediately with `bash deploy/update.sh`. Disable with `crontab -r`.

## Load test

Starts a second server with throwaway data inside a one-off container (live worlds stay untouched), fills it with
walking bots, 8 per world, and prints answer time, updates per second, CPU and memory. Run it when nobody plays:
`docker compose run --rm --no-deps game npx tsx ../tests/load/load.mjs 800` (the number is the most players to try).

## Backups

The server makes copies of all worlds and the accounts by itself (`server/src/backup.ts`), inside the `worlds`
Docker volume under `/data/backups/`:

- `start-<time>/` at every start, i.e. after every update — the last 5 are kept;
- `YYYY-MM-DD/` once a day — kept for 14 days (`BACKUP_DAYS` to change).

Each holds `worlds/<id>.json` and `users.json`. They protect against bugs and mistakes, not against losing the
server's disk. Now and then, copy them off the server too:

```bash
# on the server: everything (worlds, accounts, backups) into one file
cd /opt/MPgame && docker run --rm -v mpgame_worlds:/d -v $PWD:/b alpine tar czf /b/mpgame-data.tgz -C /d .
# on your own computer: fetch it
scp root@<server>:/opt/MPgame/mpgame-data.tgz .
```

List the backups: `docker compose exec game ls /data/backups`

Restore one world (example: the copy from 2026-12-17):

```bash
cd /opt/MPgame
docker compose stop game
docker run --rm -v mpgame_worlds:/d alpine cp /d/backups/2026-12-17/worlds/<id>.json /d/worlds/
docker compose start game
```

Restore everything from a backup: the same with `cp -r /d/backups/<folder>/worlds/. /d/worlds/` and
`cp /d/backups/<folder>/users.json /d/`. The world ids are in the admin view (🛠 Admin → worlds).

## Save format

Worlds are JSON (`server/src/store.ts`, `SavedWorld`) with a `version` (`SAVE_VERSION`). When a change needs old
saves converted, raise `SAVE_VERSION` and add a step at the end of `migrate` in `server/src/manager.ts`; saves are
converted when the server loads them (and the start backup holds the old files).

## Try it from a phone with GitHub Codespaces

1. Open the repo on github.com, tap **Code → Codespaces → Create codespace on branch** (pick the working branch).
2. Wait until it has started. `.devcontainer/` installs everything and starts the server on port 3000.
3. Open the **Ports** tab, and open the forwarded address of port 3000 in a browser. That is the game.
4. To let friends join, set the port's visibility to **Public** in the Ports tab, and share the address.

Stop the codespace when done to save your free hours. Server log: `/tmp/mpgame-server.log`.
Restart the server manually with `bash .devcontainer/start.sh`.
