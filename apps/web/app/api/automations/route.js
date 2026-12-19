import { NextResponse } from "next/server";
import { getDb, isoNow } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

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
  const trigger = String(body.trigger || "").trim();
  if (!name) return NextResponse.json({ error: "Name is required" }, { status: 400 });
  if (!trigger) return NextResponse.json({ error: "Trigger is required" }, { status: 400 });

  const db = await getDb();
  const info = await db.insert(
    "INSERT INTO automations (name, trigger, steps, status, enrolled, open_rate, created_at) VALUES (?, ?, ?, 'paused', 0, 0, ?)",
    [name, trigger, Math.max(1, Math.min(12, Number(body.steps) || 3)), isoNow()]
  );

  return NextResponse.json({ ok: true, id: info.lastInsertRowid });
}
