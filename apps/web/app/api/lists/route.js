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
  if (!name) return NextResponse.json({ error: "List name is required" }, { status: 400 });

  const db = await getDb();
  const info = await db.insert(
    "INSERT INTO lists (name, description, created_at) VALUES (?, ?, ?)",
    [name, String(body.description || "").trim(), isoNow()]
  );
  return NextResponse.json({ ok: true, id: info.lastInsertRowid });
}
