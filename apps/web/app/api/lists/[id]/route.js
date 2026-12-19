import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export async function DELETE(request, { params }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const db = await getDb();
  const list = await db.get("SELECT id FROM lists WHERE id = ?", [Number(id)]);
  if (!list) return NextResponse.json({ error: "Not found" }, { status: 404 });

  await db.run("UPDATE contacts SET list_id = NULL WHERE list_id = ?", [Number(id)]);
  await db.run("DELETE FROM lists WHERE id = ?", [Number(id)]);
  return NextResponse.json({ ok: true });
}
