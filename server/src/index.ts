import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { existsSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { WebSocketServer } from "ws";
import type { ClientMsg } from "@mpgame/shared";
import { guestLogin, verifyToken, type User } from "./auth.js";
import { FileWorldStore } from "./store.js";
import { WorldManager } from "./manager.js";
import type { World } from "./world.js";

const PORT = Number(process.env.PORT ?? 3000);
const DATA_DIR = process.env.DATA_DIR ?? resolve("data/worlds");
const CLIENT_DIST = resolve(process.env.CLIENT_DIST ?? "../client/dist");

const manager = new WorldManager(new FileWorldStore(DATA_DIR));
await manager.load();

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

function authed(req: IncomingMessage): User | null {
  const h = req.headers.authorization ?? "";
  return verifyToken(h.startsWith("Bearer ") ? h.slice(7) : null);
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

    if (req.method === "POST" && path === "/api/login") {
      const { name } = await readJson(req);
      const { user, token } = guestLogin(String(name ?? ""));
      return reply(res, 200, { user, token });
    }
    const user = authed(req);
    if (!user) return reply(res, 401, { error: "Not logged in" });

    if (req.method === "GET" && path === "/api/worlds") return reply(res, 200, manager.listFor(user));
    if (req.method === "POST" && path === "/api/worlds") {
      const { name } = await readJson(req);
      return reply(res, 200, manager.info(await manager.create(user, String(name ?? ""))));
    }
    reply(res, 404, { error: "Unknown endpoint" });
  } catch (e) {
    console.error(e);
    reply(res, 400, { error: "Bad request" });
  }
});

// ---------- WebSocket: /ws?token=...&code=... ----------
const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 1024 });

wss.on("connection", (ws, req) => {
  const q = new URL(req.url ?? "", "http://x").searchParams;
  const user = verifyToken(q.get("token"));
  const fail = (message: string) => { ws.send(JSON.stringify({ t: "error", message })); ws.close(); };
  if (!user) return fail("Not logged in");

  const world: World | undefined = manager.open(q.get("code") ?? "");
  if (!world) return fail("No world with that code");
  if (!world.join(user, ws)) return fail("World is full");

  ws.on("message", (raw) => {
    try { world.handle(user, JSON.parse(raw.toString()) as ClientMsg); } catch { /* ignore malformed */ }
  });
  ws.on("close", () => world.leave(user, ws));
});

server.listen(PORT, () => console.log(`MPgame server on http://localhost:${PORT}`));

const stop = async () => { await manager.shutdown(); process.exit(0); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
