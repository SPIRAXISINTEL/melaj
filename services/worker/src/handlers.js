/* Job handlers — shared by the BullMQ worker and the web app's inline mode.
   Depends only on @melaj/db + @melaj/engines (never on bullmq), so the web
   bundle can import this file safely. */

import { getClient, ensureSchema, ensureColumns } from "@melaj/db";
import { verifyEmail, spamScore, analyzeDeliverability, sendViaSmtp } from "@melaj/engines";

async function db() {
  await ensureSchema();
  await ensureColumns("inbox_tests", { eml_raw: "TEXT" });
  return getClient();
}

const isoNow = () => new Date().toISOString().slice(0, 19).replace("T", " ");

async function mapPool(items, limit, fn) {
  const queue = [...items];
  const workers = Array.from({ length: Math.min(limit, queue.length || 1) }, async () => {
    while (queue.length) {
      const item = queue.shift();
      await fn(item);
    }
  });
  await Promise.all(workers);
}

/* ---------------- verification runs ---------------- */

async function processVerifyRun(payload) {
  const client = await db();
  const runId = Number(payload.runId);
  const run = await client.get("SELECT * FROM verification_runs WHERE id = ?", [runId]);
  if (!run) throw new Error(`run ${runId} not found`);
  if (run.status === "done") return;

  await client.run("UPDATE verification_runs SET status='running' WHERE id=?", [runId]);

  // content-level spam score once for the whole run (same message to everyone)
  let spamInfo = { score: 0, verdict: "n/a", engine: "n/a" };
  if (run.campaign_id) {
    const c = await client.get("SELECT * FROM campaigns WHERE id=?", [run.campaign_id]);
    if (c) {
      spamInfo = await spamScore({ subject: c.subject, html: c.body, text: "" });
    }
  }

  const pending = await client.all(
    "SELECT id, email FROM verification_results WHERE run_id = ? AND status = 'pending'",
    [runId]
  );

  const counters = { deliverable: 0, risky: 0, invalid: 0, unknown: 0, spamSum: 0, done: 0 };

  await mapPool(pending, 6, async (row) => {
    let res;
    try {
      res = await verifyEmail(row.email);
    } catch (e) {
      res = { status: "unknown", score: 25, checks: [], details: { error: e.message }, engine: "error" };
    }
    counters[res.status] = (counters[res.status] || 0) + 1;
    counters.spamSum += spamInfo.score || 0;
    counters.done += 1;

    await client.run(
      `UPDATE verification_results
       SET status=?, score=?, checks=?, spam_score=?, spam_verdict=?, details=?
       WHERE id=?`,
      [
        res.status,
        res.score ?? 0,
        JSON.stringify(res.checks || []),
        spamInfo.score || 0,
        spamInfo.verdict || "",
        JSON.stringify({ engine: res.engine, ...(res.details || {}) }),
        row.id,
      ]
    );

    if (counters.done % 10 === 0 || counters.done === pending.length) {
      await client.run(
        `UPDATE verification_runs SET processed=?, deliverable=?, risky=?, invalid=?, unknown=?, avg_spam=? WHERE id=?`,
        [
          counters.done,
          counters.deliverable,
          counters.risky,
          counters.invalid,
          counters.unknown,
          pending.length ? Math.round((counters.spamSum / counters.done) * 10) / 10 : 0,
          runId,
        ]
      );
    }
  });

  await client.run(
    `UPDATE verification_runs SET status='done', finished_at=?, processed=?, deliverable=?, risky=?, invalid=?, unknown=? WHERE id=?`,
    [isoNow(), counters.done, counters.deliverable, counters.risky, counters.invalid, counters.unknown, runId]
  );
}

/* ---------------- EML analysis (inbox lab) ---------------- */

async function processAnalyzeEml(payload) {
  const client = await db();
  const testId = Number(payload.testId);
  const test = await client.get("SELECT * FROM inbox_tests WHERE id = ?", [testId]);
  if (!test) throw new Error(`test ${testId} not found`);
  if (!test.eml_raw) throw new Error("test has no EML attached");

  const report = await analyzeDeliverability(test.eml_raw, { name: test.subject || "Seed test" });

  const info = await client.insert(
    `INSERT INTO deliverability_reports
     (test_id, name, grade, score, factors, summary, headers, mime, links, spam_engine, spam_score, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      testId,
      report.name,
      report.grade,
      report.score,
      JSON.stringify(report.factors),
      report.summary,
      JSON.stringify(report.headers),
      JSON.stringify(report.mime),
      JSON.stringify(report.links),
      report.spam.engine,
      report.spam.score,
      isoNow(),
    ]
  );

  const placement = report.placement && report.placement !== "unknown" ? report.placement : test.placement || "inbox";
  await client.run(
    `UPDATE inbox_tests SET status='analyzed', placement=?, report_id=?, analyzed_at=? WHERE id=?`,
    [placement, info.lastInsertRowid, isoNow(), testId]
  );
  return { reportId: info.lastInsertRowid, grade: report.grade };
}

/* ---------------- seed test sending ---------------- */

async function processSeedSend(payload) {
  const client = await db();
  const testId = Number(payload.testId);
  const test = await client.get("SELECT * FROM inbox_tests WHERE id = ?", [testId]);
  if (!test) throw new Error(`test ${testId} not found`);
  const seed = await client.get("SELECT * FROM inbox_seeds WHERE id = ?", [test.seed_id]);
  if (!seed) throw new Error("seed account missing");

  const brand = await client.get(
    "SELECT * FROM brands ORDER BY is_default DESC, id LIMIT 1"
  );

  try {
    const result = await sendViaSmtp({
      to: seed.email,
      subject: test.subject || "Melaj inbox placement test",
      html:
        payload.html ||
        `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px">
          <h2 style="color:#17161f">Inbox placement test</h2>
          <p>This is a seed test from ${brand?.name || "Melaj"} — if you can read it, delivery worked.</p>
          <p style="color:#8b899b;font-size:12px">Sent ${new Date().toUTCString()}</p>
        </div>`,
      from: test.from_domain ? `seed-test@${test.from_domain}` : brand?.sender_email,
      fromName: brand?.name,
    });

    const simulated = result.mode === "simulated";
    await client.run(
      `UPDATE inbox_tests SET status=?, placement=?, error='' WHERE id=?`,
      [simulated ? "simulated" : "sent", simulated ? result.placement || "" : "", testId]
    );
    return result;
  } catch (e) {
    await client.run(`UPDATE inbox_tests SET status='failed', error=? WHERE id=?`, [
      String(e.message || e).slice(0, 400),
      testId,
    ]);
    throw e;
  }
}

/* ---------------- dispatcher ---------------- */

export async function processJob(job) {
  const { type, payload = {} } = job;
  switch (type) {
    case "verify-run":
      return processVerifyRun(payload);
    case "analyze-eml":
      return processAnalyzeEml(payload);
    case "seed-send":
      return processSeedSend(payload);
    default:
      throw new Error(`unknown job type: ${type}`);
  }
}
