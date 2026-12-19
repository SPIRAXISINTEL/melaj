import { NextResponse } from "next/server";
import { getDb, isoNow } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { enqueue } from "@/lib/queue";

/* Inbox placement tests: send a message to one of your seed inboxes
   (real SMTP when configured, simulated otherwise), then attach the
   received .EML for full deliverability analysis. */

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const db = await getDb();
  const tests = await db.all(
    `SELECT t.*, s.email AS seed_email, s.provider, r.grade, r.score AS report_score
     FROM inbox_tests t
     LEFT JOIN inbox_seeds s ON s.id = t.seed_id
     LEFT JOIN deliverability_reports r ON r.id = t.report_id
     ORDER BY t.id DESC LIMIT 100`
  );
  return NextResponse.json({ tests });
}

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
  const seedId = Number(body.seed_id);
  const seed = await db.get("SELECT * FROM inbox_seeds WHERE id = ?", [seedId]);
  if (!seed) return NextResponse.json({ error: "Pick a seed account first" }, { status: 400 });

  const info = await db.insert(
    `INSERT INTO inbox_tests (seed_id, subject, from_domain, status, created_at)
     VALUES (?, ?, ?, 'queued', ?)`,
    [
      seedId,
      String(body.subject || "Melaj inbox placement test").slice(0, 200),
      String(body.from_domain || "").trim().toLowerCase(),
      isoNow(),
    ]
  );
  const testId = info.lastInsertRowid;

  const job = await enqueue("seed-send", { testId, html: body.html || null });
  return NextResponse.json({ ok: true, testId, mode: job.mode });
}
