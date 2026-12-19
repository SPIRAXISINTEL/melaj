/* SQLite driver (better-sqlite3) — local dev & Docker mode.
   Sync API wrapped so the whole layer is uniformly async. */

export async function createSqliteDriver({ path = "data/melaj.db" } = {}) {
  // Variable specifiers keep better-sqlite3 (native .node addon) out of the
  // Cloudflare worker bundle — this driver only ever runs on Node/Docker.
  // identifiers (not foldable string expressions) → never statically bundled
  const sqlitePkg = ["better", "-", "sqlite3"].join("");
  const { default: Database } = await import(/* webpackIgnore: true */ sqlitePkg);
  const fsName = ["f", "s"].join("");
  const pathName = ["pa", "th"].join("");
  const fs = await import(/* webpackIgnore: true */ fsName);
  const p = await import(/* webpackIgnore: true */ pathName);
  const dir = p.dirname(path);
  fs.mkdirSync(dir, { recursive: true });

  const raw = new Database(path);
  raw.pragma("journal_mode = WAL");
  raw.pragma("foreign_keys = ON");

  return {
    dialect: "sqlite",
    kind: "sqlite",
    raw,
    async all(sql, params = []) {
      return raw.prepare(sql).all(...params);
    },
    async get(sql, params = []) {
      return raw.prepare(sql).get(...params);
    },
    async run(sql, params = []) {
      const info = raw.prepare(sql).run(...params);
      return { changes: info.changes, lastInsertRowid: Number(info.lastInsertRowid) };
    },
    async insert(sql, params = []) {
      // RETURNING works on SQLite ≥3.35 (bundled with better-sqlite3)
      const row = raw.prepare(`${sql} RETURNING id`).get(...params);
      return { changes: 1, lastInsertRowid: row?.id ?? null };
    },
    async exec(sql) {
      raw.exec(sql);
    },
    /* Same interface as the D1 driver's batch() — Node has no query budget,
       so this is a simple sequential loop (schema + bulk seed share it). */
    async batch(items) {
      const out = [];
      for (const { sql, params = [] } of items) {
        const info = raw.prepare(sql).run(...params);
        out.push({ changes: info.changes, lastInsertRowid: Number(info.lastInsertRowid) });
      }
      return out;
    },
    async close() {
      raw.close();
    },
  };
}
