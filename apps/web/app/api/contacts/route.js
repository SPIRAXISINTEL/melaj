import { NextResponse } from "next/server";
import { getDb, isoNow } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
  const listId = body.list_id ? Number(body.list_id) : null;
  const items = Array.isArray(body.contacts)
    ? body.contacts
    : [{ email: body.email, name: body.name, tags: body.tags }];

  const now = isoNow();
  let added = 0;
  const skipped = [];
  for (const item of items) {
    const email = String(item.email || "").trim().toLowerCase();
    if (!EMAIL_RE.test(email)) {
      skipped.push(item.email || "(empty)");
      continue;
    }
    const dup = await db.get(
      "SELECT id FROM contacts WHERE email = ? AND COALESCE(list_id, 0) = ?",
      [email, listId ?? 0]
    );
    if (dup) {
      skipped.push(email);
      continue;
    }
    await db.run(
      `INSERT INTO contacts (list_id, email, name, status, tags, source, created_at)
       VALUES (?, ?, ?, 'subscribed', ?, ?, ?)`,
      [listId, email, String(item.name || "").trim(), String(item.tags || "").trim(), String(item.source || "manual"), now]
    );
    added++;
  }

  if (added === 0) {
    return NextResponse.json(
      { error: skipped.length ? "No new valid emails found (duplicates or invalid)" : "Nothing to import" },
      { status: 400 }
    );
  }
  return NextResponse.json({ ok: true, added, skipped });
}

export async function DELETE(request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body = {};
  try {
    body = await request.json();
  } catch {}
  const ids = Array.isArray(body.ids) ? body.ids.map(Number) : [];
  if (!ids.length) return NextResponse.json({ error: "No ids provided" }, { status: 400 });

  const db = await getDb();
  for (const id of ids) await db.run("DELETE FROM contacts WHERE id = ?", [id]);
  return NextResponse.json({ ok: true, removed: ids.length });
}
