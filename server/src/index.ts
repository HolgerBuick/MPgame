import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { existsSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { dirname, extname, join, normalize, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { WebSocketServer } from "ws";
import { CROPS, type ClientMsg } from "@mpgame/shared";
import { issueToken, readToken, type User } from "./auth.js";
import { UserStore, type Account } from "./users.js";
import { FileWorldStore } from "./store.js";
import { startBackups } from "./backup.js";
import { Bucket, MSG_BURST, MSG_DROPS, MSG_PER_SEC, Window } from "./limit.js";

// For automated tests only: GROW_SCALE=0.1 lets plants grow ten times faster (the game client doesn't know).
const growScale = Number(process.env.GROW_SCALE);
if (growScale > 0 && growScale !== 1) for (const d of Object.values(CROPS)) d.growMs = Math.round(d.growMs * growScale);
import { MAX_OWN_WORLDS, WorldManager } from "./manager.js";
import { Reports } from "./reports.js";
import { numbers } from "./numbers.js";
import { Push } from "./push.js";
import type { World } from "./world.js";

const PORT = Number(process.env.PORT ?? 3000);
const DATA_DIR = process.env.DATA_DIR ?? resolve("data/worlds");
const CLIENT_DIST = resolve(process.env.CLIENT_DIST ?? "../client/dist");

const USERS_FILE = process.env.USERS_FILE ?? join(dirname(DATA_DIR), "users.json");
// Copies of all worlds and accounts before anything is loaded (and daily), see backup.ts.
await startBackups({
  worldsDir: DATA_DIR, usersFile: USERS_FILE, backupDir: process.env.BACKUP_DIR ?? join(dirname(DATA_DIR), "backups"),
  keepDays: Number(process.env.BACKUP_DAYS) || 14,
});
const manager = new WorldManager(new FileWorldStore(DATA_DIR));
await manager.load();
const users = new UserStore(USERS_FILE);
// ideas/problems from players and errors from their browsers, for the admins (reports.ts)
const reports = new Reports(process.env.REPORTS_FILE ?? join(dirname(DATA_DIR), "reports.json"));
await reports.load();
await users.load();
// reminders on the phone for players who switched them on (push.ts); PUSH_SINK/PUSH_CHECK_MS are for tests
const push = new Push(process.env.PUSH_FILE ?? join(dirname(DATA_DIR), "push.json"),
  { contact: process.env.PUSH_CONTACT, sink: process.env.PUSH_SINK });
await push.load();
push.start(Number(process.env.PUSH_CHECK_MS) || 15 * 60_000, () => manager.all(), (id) => manager.isOnline(id));

// ---------- tiny JSON API ----------
async function readJson(req: IncomingMessage): Promise<any> {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 10_000) throw new Error("too large");
  }
  return body ? JSON.parse(body) : {};
}

function reply(res: ServerResponse, status: number, data: unknown) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(data));
}

/** The account a token belongs to, if the token is still valid. */
function accountFor(token: string | null | undefined): Account | null {
  const t = readToken(token);
  const a = t ? users.get(t.id) : undefined;
  return a && a.pv === t!.pv ? a : null;
}
function authed(req: IncomingMessage): Account | null {
  const h = req.headers.authorization ?? "";
  return accountFor(h.startsWith("Bearer ") ? h.slice(7) : null);
}
const asUser = (a: Account): User => ({ id: a.id, name: a.name });
const me = (a: Account) => ({ id: a.id, name: a.name, admin: a.admin, mustChange: a.mustChange });

// Against password guessing: at most 10 failed logins per address in 10 minutes; against account floods: at most
// 20 new accounts per address an hour (a family or a school behind one address still gets plenty).
const failedLogins = new Window(10, 10 * 60_000);
const newAccounts = new Window(20, 60 * 60_000);
function clientIp(req: IncomingMessage) {
  const fwd = String(req.headers["x-forwarded-for"] ?? "").split(",")[0].trim(); // set by Caddy
  return fwd || req.socket.remoteAddress || "?";
}

const MIME: Record<string, string> = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".map": "application/json",
  ".webmanifest": "application/manifest+json",
};

const COMPRESSIBLE = new Set([".html", ".js", ".css", ".json", ".svg", ".map", ".webmanifest"]);
const gzipCache = new Map<string, Buffer>(); // key: path + modification time, so a rebuild is picked up

async function serveStatic(req: IncomingMessage, res: ServerResponse) {
  if (!existsSync(CLIENT_DIST)) {
    res.writeHead(404, { "content-type": "text/plain" });
    return res.end("Client not built. Run `npm run build`, or use `npm run dev:client` (port 5173).");
  }
  const url = new URL(req.url ?? "/", "http://x");
  let file = normalize(join(CLIENT_DIST, url.pathname === "/" ? "index.html" : url.pathname));
  if (!file.startsWith(CLIENT_DIST)) { res.writeHead(403); return res.end(); }
  try {
    const data = await readFile(file);
    const ext = extname(file);
    const headers: Record<string, string> = {
      "content-type": MIME[ext] ?? "application/octet-stream",
      // Built assets have a content hash in their name and never change; the page itself is always re-checked.
      "cache-control": url.pathname.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache",
      vary: "accept-encoding",
    };
    if (COMPRESSIBLE.has(ext) && /\bgzip\b/.test(String(req.headers["accept-encoding"] ?? ""))) {
      const key = `${file}:${(await stat(file)).mtimeMs}`;
      let gz = gzipCache.get(key);
      if (!gz) { gz = gzipSync(data, { level: 9 }); gzipCache.set(key, gz); }
      headers["content-encoding"] = "gzip";
      res.writeHead(200, headers);
      return res.end(gz);
    }
    res.writeHead(200, headers);
    res.end(data);
  } catch {
    res.writeHead(404); res.end("Not found");
  }
}

const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url ?? "/", "http://x").pathname;
    if (!path.startsWith("/api/")) return await serveStatic(req, res);

    const m = req.method;
    if (m === "POST" && (path === "/api/login" || path === "/api/register")) {
      const { name, password } = await readJson(req);
      const n = String(name ?? ""), pw = String(password ?? "");
      const ip = clientIp(req);
      if (path === "/api/register") {
        if (newAccounts.full(ip)) return reply(res, 429, { error: "tooManyNew" });
        try {
          const a = await users.create(n, pw);
          newAccounts.add(ip);
          return reply(res, 200, { token: issueToken(a.id, a.pv), user: me(a) });
        } catch (e) {
          return reply(res, 400, { error: (e as Error).message }); // nameShort, nameTaken, passwordShort
        }
      }
      if (failedLogins.full(ip)) return reply(res, 429, { error: "tooMany" });
      const a = await users.check(n, pw);
      if (!a) { failedLogins.add(ip); return reply(res, 401, { error: "wrongLogin" }); }
      return reply(res, 200, { token: issueToken(a.id, a.pv), user: me(a) });
    }
    const user = authed(req);
    if (!user) return reply(res, 401, { error: "Not logged in" });

    if (m === "GET" && path === "/api/me") return reply(res, 200, me(user));
    if (m === "POST" && path === "/api/password") {
      const { old, password } = await readJson(req);
      if (!(await users.check(user.name, String(old ?? "")))) return reply(res, 400, { error: "wrongPassword" });
      if (String(password) === String(old)) return reply(res, 400, { error: "samePassword" });
      try { await users.setPassword(user, String(password ?? "")); } catch (e) { return reply(res, 400, { error: (e as Error).message }); }
      return reply(res, 200, { token: issueToken(user.id, user.pv), user: me(user) });
    }
    if (user.mustChange) return reply(res, 403, { error: "mustChange" }); // first choose a real password

    if (m === "GET" && path === "/api/worlds") return reply(res, 200, manager.listFor(user));
    if (m === "POST" && (path === "/api/feedback" || path === "/api/report")) {
      const { text, world } = await readJson(req);
      const kept = reports.add(user.id, path === "/api/feedback" ? "feedback" : "error", user.name, text, world);
      return kept || path === "/api/report" ? reply(res, 200, { ok: true }) : reply(res, 400, { error: "notKept" });
    }
    // reminders: the server's public key (for the browser's subscribe) and this account's devices
    if (m === "GET" && path === "/api/push") return reply(res, 200, { key: push.publicKey(), devices: push.devices(user.id) });
    if (m === "POST" && path === "/api/push") {
      const { sub, lang, tz } = await readJson(req);
      const origin = typeof req.headers.origin === "string" ? req.headers.origin : undefined;
      return push.subscribe(user.id, sub, lang, tz, origin) ? reply(res, 200, { ok: true }) : reply(res, 400, { error: "Bad request" });
    }
    if (m === "POST" && path === "/api/push/off") {
      const { endpoint } = await readJson(req);
      push.unsubscribe(user.id, endpoint);
      return reply(res, 200, { ok: true });
    }
    if (m === "POST" && path === "/api/worlds") {
      const { name } = await readJson(req);
      if (manager.ownedBy(user.id) >= MAX_OWN_WORLDS) return reply(res, 400, { error: "tooManyWorlds" });
      return reply(res, 200, manager.info(await manager.create(asUser(user), String(name ?? ""))));
    }

    // ---- admin ----
    if (path.startsWith("/api/admin/")) {
      if (!user.admin) return reply(res, 403, { error: "Not an admin" });
      const nameOf = (id: string) => users.get(id)?.name ?? "—";
      const parts = path.split("/").slice(3); // ["worlds", id?] or ["users", id?, action?]
      if (parts[0] === "worlds") {
        if (m === "GET" && parts.length === 1) {
          return reply(res, 200, manager.all().sort((x, y) => y.created - x.created).map((w) => {
            const i = manager.adminInfo(w);
            return { ...i, ownerName: nameOf(w.owner), memberNames: w.members.map(nameOf) };
          }));
        }
        if (m === "DELETE" && parts.length === 1) {
          const ids = manager.all().map((w) => w.id);
          for (const id of ids) await manager.delete(id);
          return reply(res, 200, { deleted: ids.length });
        }
        if (m === "DELETE" && parts[1]) return reply(res, (await manager.delete(parts[1])) ? 200 : 404, {});
      }
      if (parts[0] === "numbers" && m === "GET") return reply(res, 200, numbers(manager.all(), users.all()));
      if (parts[0] === "reports") {
        if (m === "GET") return reply(res, 200, reports.all());
        if (m === "DELETE") { await reports.clear(); return reply(res, 200, {}); }
      }
      if (parts[0] === "users") {
        if (m === "GET" && parts.length === 1) {
          const worlds = manager.all();
          return reply(res, 200, users.all().sort((x, y) => y.created - x.created).map((a) => ({
            id: a.id, name: a.name, admin: a.admin, created: a.created, lastLogin: a.lastLogin,
            worlds: worlds.filter((w) => w.members.includes(a.id)).map((w) => w.name),
          })));
        }
        const target = parts[1] ? users.get(parts[1]) : undefined;
        if (!target) return reply(res, 404, { error: "No such user" });
        if (m === "DELETE" && parts.length === 2) {
          if (target.id === user.id) return reply(res, 400, { error: "notYourself" });
          manager.removeMember(target.id);
          push.forget(target.id);
          await users.delete(target.id);
          return reply(res, 200, {});
        }
        if (m === "POST" && parts[2] === "password") {
          const { password } = await readJson(req);
          try { await users.setPassword(target, String(password ?? "")); } catch (e) { return reply(res, 400, { error: (e as Error).message }); }
          return reply(res, 200, {});
        }
        if (m === "POST" && parts[2] === "admin") {
          const { admin } = await readJson(req);
          if (target.id === user.id) return reply(res, 400, { error: "notYourself" });
          await users.setAdmin(target, !!admin);
          return reply(res, 200, {});
        }
      }
    }
    reply(res, 404, { error: "Unknown endpoint" });
  } catch (e) {
    console.error(e);
    reply(res, 400, { error: "Bad request" });
  }
});

// ---------- WebSocket: /ws?token=...&code=... ----------
const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 1024 });

// A phone that loses its network says nothing: ask now and then, and let go of whoever doesn't answer, so no ghost
// stands on the island and takes a place.
const alive = new WeakSet<object>();
const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (!alive.has(ws)) { ws.terminate(); continue; }
    alive.delete(ws);
    ws.ping();
  }
}, 30_000);

wss.on("connection", (ws, req) => {
  alive.add(ws);
  ws.on("pong", () => alive.add(ws));
  const q = new URL(req.url ?? "", "http://x").searchParams;
  const account = accountFor(q.get("token"));
  const fail = (message: string) => { ws.send(JSON.stringify({ t: "error", message })); ws.close(); };
  if (!account || account.mustChange) return fail("Not logged in");
  const user = asUser(account);

  const world: World | undefined = manager.open(q.get("code") ?? "");
  if (!world) return fail("No world with that code");
  if (!world.join(user, ws)) return fail("World is full");

  push.seen(user.id);
  const bucket = new Bucket(MSG_BURST, MSG_PER_SEC);
  let dropped = 0;
  ws.on("message", (raw) => {
    if (!bucket.take()) { // a flood: dropped, and a client that keeps flooding is sent away
      if (++dropped > MSG_DROPS) ws.close(1008, "Too many messages");
      return;
    }
    try { world.handle(user, JSON.parse(raw.toString()) as ClientMsg); } catch { /* ignore malformed */ }
  });
  ws.on("close", () => { world.leave(user, ws); push.seen(user.id); });
});

server.listen(PORT, () => console.log(`MPgame server on http://localhost:${PORT}`));

const stop = async () => { clearInterval(heartbeat); push.stop(); await manager.shutdown(); process.exit(0); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
