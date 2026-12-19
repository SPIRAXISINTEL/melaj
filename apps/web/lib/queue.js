import { getDb, isoNow } from "./db";

/* Job queue — two modes:
 *
 *   QUEUE_MODE=inline (default) … jobs run in-process right after being
 *                                 enqueued. Zero dependencies, works in dev
 *                                 and on serverless (Cloudflare).
 *   QUEUE_MODE=queue            … jobs go to Redis via BullMQ; run `npm run
 *                                 worker` to consume them (Docker mode).
 *
 * Every job also lands in the `jobs` table as an audit trail / DB-poll
 * fallback for environments without Redis.
 */

export async function enqueue(type, payload = {}) {
  const db = await getDb();
  const now = isoNow();
  const info = await db.insert(
    "INSERT INTO jobs (type, payload, status, attempts, created_at, updated_at) VALUES (?, ?, 'queued', 0, ?, ?)",
    [type, JSON.stringify(payload), now, now]
  );
  const jobId = info.lastInsertRowid;

  const mode = (process.env.QUEUE_MODE || "inline").toLowerCase();

  if (mode === "queue" && process.env.REDIS_URL) {
    try {
      // Variable specifier + webpackIgnore: bullmq/ioredis are never bundled
      // (webpack local build AND the Cloudflare worker) — only loaded at
      // runtime in Node queue mode.
      const pkg = "bullmq";
      const { Queue } = await import(/* webpackIgnore: true */ pkg);
      const queue = new Queue("melaj-jobs", {
        connection: { url: process.env.REDIS_URL },
      });
      await queue.add(type, { jobId, type, payload });
      await queue.close();
      return { jobId, mode: "queue" };
    } catch (e) {
      // Redis unreachable → fall back to inline so nothing stalls
      console.warn(`[queue] Redis unavailable (${e.message}); running inline`);
    }
  }

  // Inline execution — AWAITED, not fire-and-forget: on Cloudflare a
  // setTimeout after the response is never run (the isolate stops), so
  // fire-and-forget jobs would silently never execute. Awaiting works on
  // both Workers and Node; failures are recorded in the jobs table.
  try {
    await runInline(jobId, type, payload);
  } catch (e) {
    console.error(`[queue] inline job ${type} failed:`, e.message);
  }
  return { jobId, mode: "inline" };
}

async function runInline(jobId, type, payload) {
  const db = await getDb();
  await db.run("UPDATE jobs SET status='running', attempts=attempts+1, updated_at=? WHERE id=?", [
    isoNow(),
    jobId,
  ]);
  try {
    const { processJob } = await import("@melaj/worker/handlers");
    await processJob({ type, payload });
    await db.run("UPDATE jobs SET status='done', updated_at=? WHERE id=?", [isoNow(), jobId]);
  } catch (e) {
    await db.run("UPDATE jobs SET status='failed', error=?, updated_at=? WHERE id=?", [
      String(e.message || e).slice(0, 500),
      isoNow(),
      jobId,
    ]);
    throw e;
  }
}
