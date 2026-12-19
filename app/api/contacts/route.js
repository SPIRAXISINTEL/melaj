import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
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

  const db = getDb();
  const listId = body.list_id ? Number(body.list_id) : null;
  const items = Array.isArray(body.contacts)
    ? body.contacts
    : [{ email: body.email, name: body.name, tags: body.tags }];

  const insert = db.prepare(
    `INSERT INTO contacts (list_id, email, name, status, tags, source, created_at)
     VALUES (?, ?, ?, 'subscribed', ?, ?, datetime('now'))`
  );
  let added = 0;
  const skipped = [];
  db.transaction(() => {
    for (const item of items) {
      const email = String(item.email || "").trim().toLowerCase();
      if (!EMAIL_RE.test(email)) {
        skipped.push(item.email || "(empty)");
        continue;
      }
      const dup = db
        .prepare("SELECT id FROM contacts WHERE email = ? AND COALESCE(list_id,0) = COALESCE(?,0)")
        .get(email, listId);
      if (dup) {
        skipped.push(email);
        continue;
      }
      insert.run(
        listId,
        email,
        String(item.name || "").trim(),
        String(item.tags || "").trim(),
        String(item.source || "manual")
      );
      added++;
    }
  })();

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

  const db = getDb();
  const stmt = db.prepare("DELETE FROM contacts WHERE id = ?");
  db.transaction(() => ids.forEach((id) => stmt.run(id)))();
  return NextResponse.json({ ok: true, removed: ids.length });
}
