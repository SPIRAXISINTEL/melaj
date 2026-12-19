/* PostgreSQL driver — Docker / MailVerifier mode (DATABASE_URL=postgres://…).
   Translates "?" placeholders to "$n" and keeps ids as JS numbers. */

export async function createPostgresDriver({ url }) {
  // runtime-joined specifier — pg never enters the Cloudflare worker bundle
  const pgPkg = ["p", "g"].join("");
  const { default: pg } = await import(/* webpackIgnore: true */ pgPkg);
  // int8 (bigint) comes back as string by default — normalize to number
  pg.types.setTypeParser(20, (v) => parseInt(v, 10));

  const pool = new pg.Pool({
    connectionString: url,
    max: 10,
    idleTimeoutMillis: 30000,
  });

  const to$ = (sql) => {
    let i = 0;
    return sql.replace(/\?/g, () => `$${++i}`);
  };

  return {
    dialect: "postgres",
    kind: "postgres",
    raw: pool,
    async all(sql, params = []) {
      const res = await pool.query(to$(sql), params);
      return res.rows;
    },
    async get(sql, params = []) {
      const res = await pool.query(to$(sql), params);
      return res.rows[0];
    },
    async run(sql, params = []) {
      const res = await pool.query(to$(sql), params);
      return { changes: res.rowCount ?? 0, lastInsertRowid: null };
    },
    async insert(sql, params = []) {
      const res = await pool.query(to$(sql) + " RETURNING id", params);
      return { changes: 1, lastInsertRowid: res.rows[0]?.id ?? null };
    },
    async exec(sql) {
      await pool.query(sql);
    },
    /* Same interface as the D1 driver's batch() — sequential on Postgres. */
    async batch(items) {
      const out = [];
      for (const { sql, params = [] } of items) {
        const res = await pool.query(to$(sql), params);
        out.push({ changes: res.rowCount ?? 0, lastInsertRowid: null });
      }
      return out;
    },
    async close() {
      await pool.end();
    },
  };
}
