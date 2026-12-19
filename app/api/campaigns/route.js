import { NextResponse } from "next/server";
import { getDb, getCampaign } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { sendCampaign } from "@/lib/send";

export async function POST(request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const name = String(body.name || "").trim();
  const subject = String(body.subject || "").trim();
  if (!name) return NextResponse.json({ error: "Campaign name is required" }, { status: 400 });
  if (!subject) return NextResponse.json({ error: "Subject line is required" }, { status: 400 });

  const db = getDb();
  const mode = body.mode === "now" || body.mode === "schedule" ? body.mode : "draft";
  const scheduledAt =
    mode === "schedule" && body.scheduled_at
      ? String(body.scheduled_at).slice(0, 19).replace("T", " ")
      : null;

  const info = db
    .prepare(
      `INSERT INTO campaigns (name, subject, from_name, from_email, list_id, body, status, scheduled_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      name,
      subject,
      String(body.from_name || ""),
      String(body.from_email || ""),
      body.list_id ? Number(body.list_id) : null,
      String(body.body || ""),
      mode === "schedule" ? "scheduled" : "draft",
      scheduledAt
    );

  const id = info.lastInsertRowid;
  if (mode === "now") {
    const result = await sendCampaign(id);
    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
  }

  return NextResponse.json({ ok: true, id, campaign: getCampaign(id) });
}
