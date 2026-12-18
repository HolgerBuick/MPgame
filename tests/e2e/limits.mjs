// Limits (protocol only): a normal burst of messages passes, a flood is cut off; new accounts per address are limited.
import { sleep, ok, start, stop, api, join, send, setup } from "./lib.mjs";
setup("limits");
await start();
const name = "Flut" + (Date.now() % 1000);
const tok = (await api("POST", "/api/register", { name, password: "1234" })).token;
const w = await api("POST", "/api/worlds", { name: "Flut" }, tok);
const a = await join(tok, w.code);
for (let k = 0; k < 150; k++) send(a, { t: "input", dx: k % 2 ? 0.5 : 0, dy: 0 });
await sleep(800);
ok("a burst of 150 passes", a.ws.readyState === 1);
send(a, { t: "drop", item: "wood", n: 0 }); await sleep(300);
let closed = false;
a.ws.on("close", () => (closed = true));
for (let k = 0; k < 1500; k++) send(a, { t: "input", dx: 0, dy: 0 });
await sleep(1500);
ok("a flood of 1500 at once is cut off", closed);
// new accounts: twenty per address an hour (one made above)
let last;
for (let k = 0; k < 20; k++) last = await api("POST", "/api/register", { name: `Neu${k}x${Date.now() % 1000}`, password: "1234" });
ok("the 21st account from one address waits: " + JSON.stringify(last), last.error === "tooManyNew");
const login = await api("POST", "/api/login", { name, password: "1234" });
ok("logging in still works", !!login.token);
await stop();
