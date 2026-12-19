import { NextResponse } from "next/server";
import { getDb, isoNow } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { processVerifyBatch } from "@melaj/worker/handlers";

/* Starts a pre-send verification run.
   Body: { emails?: string[], list_id?, campaign_id?, source?, smtp?: boolean }
   Creates the run + pending result rows, then enqueues the pipeline
   (inline by default, BullMQ+worker when QUEUE_MODE=queue). */
export async function POST(request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const db = await getDb();
  let emails = [];

  if (Array.isArray(body.emails)) {
    emails = body.emails
      .map((e) => String(e || "").trim().toLowerCase())
      .filter((e) => e && e.includes("@"))
      .slice(0, 5000);
  } else if (body.list_id) {
    const rows = await db.all(
      "SELECT email FROM contacts WHERE list_id = ? AND status = 'subscribed' LIMIT 5000",
      [Number(body.list_id)]
    );
    emails = rows.map((r) => r.email);
  } else if (body.campaign_id) {
    const c = await db.get("SELECT * FROM campaigns WHERE id = ?", [Number(body.campaign_id)]);
    if (!c) return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
    const rows = c.list_id
      ? await db.all(
          "SELECT email FROM contacts WHERE list_id = ? AND status = 'subscribed' LIMIT 5000",
          [c.list_id]
        )
      : await db.all("SELECT email FROM contacts WHERE status = 'subscribed' LIMIT 5000");
    emails = rows.map((r) => r.email);
  }

  // de-dup
  emails = [...new Set(emails)];
  if (!emails.length) {
    return NextResponse.json({ error: "No emails to verify" }, { status: 400 });
  }

  const source =
    body.source ||
    (body.campaign_id
      ? `campaign #${body.campaign_id}`
      : body.list_id
        ? `list #${body.list_id}`
        : "manual paste");

  const info = await db.insert(
    `INSERT INTO verification_runs (kind, source, list_id, campaign_id, total, processed, status, engine, created_at)
     VALUES (?, ?, ?, ?, ?, 0, 'queued', ?, ?)`,
    [
      body.campaign_id ? "pre-send" : body.list_id ? "list" : "manual",
      source,
      body.list_id ? Number(body.list_id) : null,
      body.campaign_id ? Number(body.campaign_id) : null,
      emails.length,
      process.env.REACHER_URL ? "reacher+builtin" : "builtin",
      isoNow(),
    ]
  );
  const runId = info.lastInsertRowid;

  // Bulk pending rows in chunks of 100 — never one query per email (Workers
  // Free allows ~50 D1 subrequests per request; a 5,000-email run would be
  // 5,000 queries in a single POST otherwise).
  const at = isoNow();
  for (let i = 0; i < emails.length; i += 100) {
    const rows = emails.slice(i, i + 100);
    const placeholders = rows.map(() => "(?, ?, 'pending', 0, ?)").join(",");
    const params = [];
    for (const e of rows) params.push(runId, e, at);
    await db.run(
      `INSERT INTO verification_results (run_id, email, status, score, created_at) VALUES ${placeholders}`,
      params
    );
  }

  // First batch now; GET /api/verify/run/[id] — which the verify runner
  // already polls — processes the next batch each poll until done. This also
  // replaces the old fire-and-forget setTimeout, which never executes on
  // Cloudflare (the isolate stops when the response is sent).
  await processVerifyBatch({ runId });
  const run = await db.get("SELECT * FROM verification_runs WHERE id = ?", [runId]);

  return NextResponse.json({
    ok: true,
    runId,
    total: emails.length,
    mode: "inline",
    status: run?.status || "running",
  });
}
