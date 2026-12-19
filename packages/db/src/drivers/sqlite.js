/* SQLite driver (better-sqlite3) — local dev & Docker mode.
   Sync API wrapped so the whole layer is uniformly async. */

export async function createSqliteDriver({ path = "data/melaj.db" } = {}) {
  const { default: Database } = await import("better-sqlite3");
  const fs = await import("fs");
  const p = await import("path");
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
    async close() {
      raw.close();
    },
  };
}
