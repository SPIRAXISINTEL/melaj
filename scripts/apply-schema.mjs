#!/usr/bin/env node
/* Apply packages/db/schema.sql to D1 — idempotent (CREATE ... IF NOT EXISTS).
 *
 *   node scripts/apply-schema.mjs           # production  (database: melaj)
 *   node scripts/apply-schema.mjs --local   # local dev state (.wrangler/)
 *
 * wrangler's own file runner splits statements correctly (unlike the Worker's
 * runtime D1Database.exec(), which splits per newline) — same reason the app
 * applies the schema via db.batch() at boot.
 */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const local = process.argv.includes("--local");
const args = [
  "wrangler",
  "d1",
  "execute",
  "melaj", // D1 database name is always lowercase
  ...(local ? ["--local"] : ["--remote"]),
  "--file",
  "packages/db/schema.sql",
];

const r = spawnSync("npx", args, { cwd: root, stdio: "inherit", shell: process.platform === "win32" });
process.exit(r.status ?? 1);
