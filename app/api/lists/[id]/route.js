import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export async function DELETE(request, { params }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const db = getDb();
  const list = db.prepare("SELECT id FROM lists WHERE id = ?").get(Number(id));
  if (!list) return NextResponse.json({ error: "Not found" }, { status: 404 });

  db.transaction(() => {
    db.prepare("UPDATE contacts SET list_id = NULL WHERE list_id = ?").run(Number(id));
    db.prepare("DELETE FROM lists WHERE id = ?").run(Number(id));
  })();
  return NextResponse.json({ ok: true });
}
