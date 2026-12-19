import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export async function PATCH(request, { params }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const fields = ["name", "tags", "status"];
  const sets = [];
  const args = [];
  for (const f of fields) {
    if (typeof body[f] === "string") {
      if (f === "status" && !["subscribed", "unsubscribed", "bounced"].includes(body[f])) {
        return NextResponse.json({ error: "Invalid status" }, { status: 400 });
      }
      sets.push(`${f} = ?`);
      args.push(body[f]);
    }
  }
  if (!sets.length) return NextResponse.json({ error: "Nothing to update" }, { status: 400 });

  const db = await getDb();
  const info = await db.run(`UPDATE contacts SET ${sets.join(", ")} WHERE id = ?`, [
    ...args,
    Number(id),
  ]);
  if (!info.changes) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(request, { params }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const db = await getDb();
  const info = await db.run("DELETE FROM contacts WHERE id = ?", [Number(id)]);
  if (!info.changes) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
