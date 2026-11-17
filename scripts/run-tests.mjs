// Portable test runner: expands test files itself because `node --test "<glob>"` only works on Node >= 21.
// Usage: node scripts/run-tests.mjs <dir> [--serial]
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const dir = process.argv[2];
const serial = process.argv.includes("--serial");
if (!dir) {
  console.error("usage: run-tests.mjs <dir> [--serial]");
  process.exit(2);
}
const files = readdirSync(dir).filter((f) => f.endsWith(".test.mjs")).sort().map((f) => join(dir, f));
if (files.length === 0) {
  console.error(`No test files in ${dir}`);
  process.exit(1);
}
const args = ["--test", ...(serial ? ["--test-concurrency=1"] : []), ...files];
process.exit(spawnSync(process.execPath, args, { stdio: "inherit" }).status ?? 1);
