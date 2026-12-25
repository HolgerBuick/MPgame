// Runs the end-to-end scenarios one after another (each starts its own server): `npm run test:e2e`
// Only some: `npm run test:e2e -- farm ui`. Server output: E2E_LOG=1. Screenshots land in tests/e2e/out/.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const all = ["farm", "fun", "easy", "veh", "plane", "ui", "ui2", "dop", "start", "daily", "together", "deco", "depth", "polish", "move", "season", "comfort", "care", "whose", "bees", "limits", "ranks", "undo", "push", "beach", "visitor", "pets", "reconnect", "board"];
const pick = process.argv.slice(2);
const run = pick.length ? all.filter((n) => pick.includes(n)) : all;
if (!fs.existsSync(path.join(here, "../../client/dist/index.html"))) { console.error("Build the client first: npm run build"); process.exit(1); }
const failed = [];
for (const name of run) {
  console.log(`\n=== ${name}`);
  // with tsx, so a scenario can import the shared rules (../../shared/src/index.ts)
  const r = spawnSync(process.execPath, ["--import", "tsx", path.join(here, `${name}.mjs`)], { stdio: "inherit", timeout: 300_000 });
  if (r.status !== 0) failed.push(name);
}
console.log(failed.length ? `\nFAILED: ${failed.join(", ")}` : `\nAll ${run.length} scenarios passed.`);
process.exit(failed.length ? 1 : 0);
