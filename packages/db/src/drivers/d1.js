/* Cloudflare D1 driver — receives the D1 binding (env.DB) from wrangler.
   No npm dependency: talks to the binding object directly. */

export function isD1Binding(x) {
  return (
    !!x &&
    typeof x === "object" &&
    typeof x.prepare === "function" &&
    typeof x.batch === "function"
  );
}

export function createD1Driver(binding) {
  return {
    dialect: "sqlite", // D1 is SQLite underneath — same schema.sql
    kind: "d1",
    raw: binding,
    async all(sql, params = []) {
      const res = await binding.prepare(sql).bind(...params).all();
      return res.results || [];
    },
    async get(sql, params = []) {
      const row = await binding.prepare(sql).bind(...params).first();
      return row ?? undefined;
    },
    async run(sql, params = []) {
      const res = await binding.prepare(sql).bind(...params).run();
      const meta = res.meta || {};
      return {
        changes: meta.changes ?? 0,
        lastInsertRowid: meta.last_row_id ?? null,
      };
    },
    async insert(sql, params = []) {
      try {
        const row = await binding
          .prepare(`${sql} RETURNING id`)
          .bind(...params)
          .first();
        if (row) return { changes: 1, lastInsertRowid: row.id };
      } catch {
        /* RETURNING unsupported — fall through */
      }
      const res = await binding.prepare(sql).bind(...params).run();
      return { changes: 1, lastInsertRowid: res.meta?.last_row_id ?? null };
    },
    async exec(sql) {
      // Only safe for SINGLE-line, single-statement SQL (e.g. ALTER). Never
      // pass the schema here: workerd's exec() splits its input on NEWLINES
      // (one query per line, statements cannot span lines), so a leading
      // "-- comment" line or any multi-line CREATE TABLE throws
      // D1_EXEC_ERROR "incomplete input" — the cause of the production /login500s.
      await binding.exec(sql);
    },
    /* One D1 call for many statements: counts as a SINGLE query against the
       Free plan's50-queries-per-invocation limit (Cloudflare D1 docs) and
       runs all statements in one transaction. Each statement may carry up to
       D1's100 bound parameters. */
    async batch(items) {
      const stmts = items.map(({ sql, params = [] }) =>
        params && params.length ? binding.prepare(sql).bind(...params) : binding.prepare(sql)
      );
      await binding.batch(stmts);
    },
    async close() {},
  };
}
