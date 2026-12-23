// Load test: starts a SECOND game server with a throwaway data folder (the live worlds stay untouched) and sends
// walking bots into it, 8 per world, in growing steps. Linux only. Usage: node tests/load/load.mjs [maxPlayers]
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "load-"));
const PORT = 3999, base = `http://127.0.0.1:${PORT}`;
const server = spawn(process.execPath, ["--import", "tsx", "src/index.ts"], {
  cwd: join(root, "server"), stdio: ["ignore", "ignore", "inherit"],
  env: { ...process.env, PORT: String(PORT), DATA_DIR: join(dir, "worlds"), USERS_FILE: join(dir, "users.json"),
    BACKUP_DIR: join(dir, "backups"), REPORTS_FILE: join(dir, "reports.json"), PUSH_FILE: join(dir, "push.json"),
    AUTH_SECRET: "load-test-only" },
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const bots = [];
let delays = [], closed = 0, code = "", updates = 0;

async function post(path, body, token, i) {
  const res = await fetch(base + path, { method: "POST", body: JSON.stringify(body), headers: {
    "content-type": "application/json", "x-forwarded-for": `10.0.${i >> 8}.${i & 255}`, // one address per bot
    ...(token ? { authorization: `Bearer ${token}` } : {}) } });
  const json = await res.json();
  if (!res.ok) throw new Error(`${path}: ${res.status} ${json.error}`);
  return json;
}

async function addBot() {
  const i = bots.length;
  const { token } = await post("/api/register", { name: `bot${i}`, password: "bot-password" }, null, i);
  if (i % 8 === 0) code = (await post("/api/worlds", { name: `Load ${i / 8}` }, token, i)).code;
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws?token=${encodeURIComponent(token)}&code=${code}`);
  await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = () => fail(new Error("connection failed")); });
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.t === "error") closed++;
    if (m.t === "state") updates++;
  };
  let dir = [1, 0], n = 0;
  const timer = setInterval(() => {
    if (ws.readyState !== 1) return;
    if (n++ % 20 === 0) { const a = Math.random() * 2 * Math.PI; dir = [Math.cos(a), Math.sin(a)]; }
    ws.send(JSON.stringify({ t: "input", dx: dir[0], dy: dir[1], ct: Date.now() }));
  }, 100);
  ws.onclose = () => { clearInterval(timer); closed++; };
  bots.push(ws);
}

// CPU seconds and memory of the test server
const usage = () => {
  const f = readFileSync(`/proc/${server.pid}/stat`, "utf8").split(") ")[1].split(" ");
  const mb = Number(/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${server.pid}/status`, "utf8"))[1]) / 1024;
  return { cpu: (Number(f[11]) + Number(f[12])) / 100, mb };
};

try {
  for (let i = 0; ; i++) {
    try { await fetch(base); break; } catch { if (i > 100) throw new Error("test server did not start"); await sleep(200); }
  }
  console.log("Players  answer (95 %)  updates/s per player  CPU (one core = 100 %)  memory");
  const max = Number(process.argv[2] ?? 400);
  for (const step of [8, 40, 80, 160, 240, 320, 400, 600, 800].filter((s) => s <= max)) {
    while (bots.length < step) await addBot();
    await sleep(3000);
    delays = []; updates = 0;
    const a = usage(), t = Date.now();
    while (Date.now() - t < 15000) { // how long the busy server takes to answer a simple request
      const s = performance.now();
      await (await fetch(base + "/")).arrayBuffer();
      delays.push(performance.now() - s);
      await sleep(100);
    }
    const rate = (updates / step / ((Date.now() - t) / 1000)).toFixed(1);
    const b = usage(), cpu = Math.round(((b.cpu - a.cpu) / ((Date.now() - t) / 1000)) * 100);
    delays.sort((x, y) => x - y);
    const p95 = delays[Math.floor(delays.length * 0.95)];
    console.log(`${String(step).padStart(7)}  ${String(Math.round(p95)).padStart(10)} ms  ${rate.padStart(20)}  ${String(cpu).padStart(21)} %  ${Math.round(b.mb)} MB`);
    if (closed || p95 > 250) { console.log("Stopping: the server can't keep up (or connections dropped)."); break; }
  }
} finally {
  for (const ws of bots) ws.close();
  server.kill("SIGKILL");
  rmSync(dir, { recursive: true, force: true });
}
process.exit(0);
