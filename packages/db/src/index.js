/* @melaj/db — one async client for three backends:
 *
 *   Cloudflare D1  … binding detected (wrangler.toml [[d1_databases]]) or DB_DRIVER=d1
 *   PostgreSQL     … DATABASE_URL=postgres://…            (Docker / MailVerifier mode)
 *   SQLite         … default, zero-dependency local boot   (data/melaj.db)
 *
 * All SQL in the app is written in the portable subset:
 *   - "?" placeholders (postgres driver rewrites to $n)
 *   - timestamps passed from JS (no datetime('now') in SQL)
 *   - INSERT … RETURNING id for last-insert ids
 */

import { createSqliteDriver } from "./drivers/sqlite.js";
import { createD1Driver, isD1Binding } from "./drivers/d1.js";
import { createPostgresDriver } from "./drivers/postgres.js";

const g = globalThis;

/** Cloudflare Worker env (vars + bindings) — null off-Workers. Cached. */
export async function getCloudflareEnv() {
  if (g.__MELAJ_ENV) return g.__MELAJ_ENV; // only cache success — a premature
  let env = null;                          // call must not poison the isolate
  try {
    const mod = await import("@opennextjs/cloudflare");
    if (typeof mod.getCloudflareContext === "function") {
      const ctx = await mod.getCloudflareContext();
      env = ctx?.env || null;
    }
  } catch {
    /* not on Cloudflare / package absent — fine */
  }
  if (env) g.__MELAJ_ENV = env;
  // Expose wrangler [vars] through process.env so plain process.env.X reads
  // (engines, auth, tracking) work identically on Workers and Node.
  if (env) {
    for (const [k, v] of Object.entries(env)) {
      if (typeof v === "string" && process.env[k] === undefined) process.env[k] = v;
    }
  }
  return env;
}

/** Try to grab the D1 binding on Cloudflare (OpenNext injects context). */
async function findD1Binding() {
  if (isD1Binding(g.__MELAJ_D1)) return g.__MELAJ_D1;
  const env = await getCloudflareEnv();
  const binding = env?.DB || env?.MELAJ_DB;
  if (isD1Binding(binding)) return binding;
  if (isD1Binding(process.env.DB)) return process.env.DB;
  return null;
}

async function createClient() {
  const driver = (process.env.DB_DRIVER || "").toLowerCase();

  if (driver === "d1" || (!driver && !process.env.DATABASE_URL)) {
    const binding = await findD1Binding();
    if (binding) return createD1Driver(binding);
    if (driver === "d1") {
      throw new Error("DB_DRIVER=d1 but no D1 binding found (wrangler.toml / context)");
    }
  }

  if (process.env.DATABASE_URL?.startsWith("postgres")) {
    return createPostgresDriver({ url: process.env.DATABASE_URL });
  }

  return createSqliteDriver({
    path: process.env.DATABASE_PATH || "data/melaj.db",
  });
}

let clientPromise;

/** Singleton client — safe across hot reloads and concurrent first requests. */
export function getClient() {
  if (!clientPromise) {
    clientPromise = createClient().catch((e) => {
      clientPromise = null; // allow retry on next request
      throw e;
    });
  }
  return clientPromise;
}

/** Split a SQL script into individual statements.
 *  Schema contract (schema.sql header): statements are separated by ";" and
 *  no ";" occurs inside one (no triggers / dollar-quoted bodies). Full-line
 *  "--" comments are stripped so no statement ever begins with a comment. */
export function splitStatements(sql) {
  return String(sql)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n")
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Run the dialect-correct schema (idempotent). SQL is bundled as a string
 *  (src/schema.js) so this works on Cloudflare Workers where there is no fs. */
export async function ensureSchema() {
  const client = await getClient();
  const { SCHEMA_SQLITE, SCHEMA_POSTGRES } = await import("./schema.js");
  const sql = client.dialect === "postgres" ? SCHEMA_POSTGRES : SCHEMA_SQLITE;
  const statements = splitStatements(sql);
  if (typeof client.batch === "function") {
    // D1 batch() = ONE query against the Free plan's50-per-invocation limit,
    // one transaction, ≤50 statements per call. NEVER binding.exec(schema):
    // workerd's exec() splits input on NEWLINES (one query per line, no
    // statement may span lines), so the leading "--" comment or any
    // multi-line CREATE TABLE throws D1_EXEC_ERROR "incomplete input" and
    // every route that boots the DB returns500 (production-only — Node's
    // exec is a real SQLite exec and silently accepts the same file).
    for (let i = 0; i < statements.length; i += 50) {
      await client.batch(statements.slice(i, i + 50).map((s) => ({ sql: s })));
    }
  } else {
    for (const s of statements) await client.exec(s);
  }
  return client;
}

/** Add columns that were introduced after the table was first created. */
export async function ensureColumns(table, wanted) {
  const client = await getClient();
  let existing;
  if (client.dialect === "postgres") {
    const rows = await client.all(
      "SELECT column_name FROM information_schema.columns WHERE table_name = ?",
      [table]
    );
    existing = new Set(rows.map((r) => r.column_name));
  } else {
    const rows = await client.all(`PRAGMA table_info(${table})`);
    existing = new Set(rows.map((r) => r.name));
  }
  for (const [col, ddl] of Object.entries(wanted)) {
    if (!existing.has(col)) await client.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${ddl}`);
  }
  return client;
}

export { createSqliteDriver, createD1Driver, createPostgresDriver };
