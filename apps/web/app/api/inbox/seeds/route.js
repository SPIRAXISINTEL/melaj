import { NextResponse } from "next/server";
import { getDb, isoNow } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { isValidEmail } from "@/lib/util";

/* Seed accounts for inbox placement testing (Gmail / Outlook / Yahoo / AOL). */

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const db = await getDb();
  const seeds = await db.all("SELECT * FROM inbox_seeds ORDER BY id");
  return NextResponse.json({ seeds });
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
  const email = String(body.email || "").trim().toLowerCase();
  if (!isValidEmail(email))
    return NextResponse.json({ error: "Enter a valid seed email" }, { status: 400 });

  const provider = String(body.provider || "custom").toLowerCase();
  const db = await getDb();
  const info = await db.insert(
    "INSERT INTO inbox_seeds (provider, email, note, active, created_at) VALUES (?, ?, ?, 1, ?)",
    [provider, email, String(body.note || ""), isoNow()]
  );
  return NextResponse.json({ ok: true, id: info.lastInsertRowid });
}

export async function DELETE(request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  let body = {};
  try {
    body = await request.json();
  } catch {}
  const db = await getDb();
  const info = await db.run("DELETE FROM inbox_seeds WHERE id = ?", [Number(body.id)]);
  if (!info.changes) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
