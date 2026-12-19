/* Melaj worker — consumes jobs two ways:
 *
 *   REDIS_URL set   → BullMQ (Redis) on the `melaj-jobs` queue  [production]
 *   Redis absent    → polls the `jobs` table every 2s           [zero-dep]
 *
 * Usage:  npm run worker        (from the monorepo root)
 * Docker: see docker-compose.yml (worker service)
 */

import { getClient, ensureSchema, ensureColumns } from "@melaj/db";
import { processJob } from "./handlers.js";

/* load repo-root env files when present (Node ≥20.12) */
for (const f of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(new URL(`../../../${f}`, import.meta.url).pathname);
  } catch {
    /* not found */
  }
}

const isoNow = () => new Date().toISOString().slice(0, 19).replace("T", " ");

async function markJob(client, id, patch) {
  const sets = [];
  const args = [];
  for (const [k, v] of Object.entries(patch)) {
    sets.push(`${k} = ?`);
    args.push(v);
  }
  sets.push("updated_at = ?");
  args.push(isoNow(), id);
  await client.run(`UPDATE jobs SET ${sets.join(", ")} WHERE id = ?`, args);
}

async function runOne(client, row) {
  await markJob(client, row.id, { status: "running", attempts: (row.attempts || 0) + 1 });
  try {
    const payload = JSON.parse(row.payload || "{}");
    await processJob({ type: row.type, payload });
    await markJob(client, row.id, { status: "done", error: "" });
    console.log(`  ✓ job #${row.id} ${row.type} done`);
  } catch (e) {
    await markJob(client, row.id, { status: "failed", error: String(e.message || e).slice(0, 500) });
    console.error(`  ✗ job #${row.id} ${row.type} failed:`, e.message);
  }
}

async function startBullMq() {
  const { Worker } = await import("bullmq");
  const connection = { url: process.env.REDIS_URL };
  const worker = new Worker(
    "melaj-jobs",
    async (job) => {
      const client = await getClient();
      const { jobId, type, payload } = job.data || {};
      if (jobId) {
        const row = await client.get("SELECT * FROM jobs WHERE id = ?", [jobId]);
        if (row) return runOne(client, row);
      }
      await processJob({ type, payload });
    },
    { connection, concurrency: 4 }
  );
  worker.on("failed", (job, err) => console.error(`  ✗ bullmq job ${job?.id}:`, err.message));
  console.log("▸ BullMQ consumer ready on queue 'melaj-jobs'");
}

async function startDbPoll() {
  console.log("▸ Redis not configured — polling the `jobs` table (zero-dep mode)");
  const client = await getClient();
  for (;;) {
    try {
      const row = await client.get(
        "SELECT * FROM jobs WHERE status = 'queued' ORDER BY id LIMIT 1"
      );
      if (row) await runOne(client, row);
      else await new Promise((r) => setTimeout(r, 2000));
    } catch (e) {
      console.error("poll error:", e.message);
      await new Promise((r) => setTimeout(r, 4000));
    }
  }
}

async function main() {
  await ensureSchema();
  await ensureColumns("inbox_tests", { eml_raw: "TEXT" });
  await ensureColumns("campaigns", { brand_id: "INTEGER DEFAULT 0", variants: "TEXT", variant_stats: "TEXT" });
  console.log("Melaj worker starting…");
  if (process.env.REDIS_URL) await startBullMq();
  else await startDbPoll();
}

main().catch((e) => {
  console.error("worker failed to start:", e);
  process.exit(1);
});
