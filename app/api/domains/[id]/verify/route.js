import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

/* Simulated DNS check: confirms the records are in place and marks the
   domain verified. Swap in a real DNS lookup when wiring a live mail server. */
export async function POST(request, { params }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const db = getDb();
  const domain = db.prepare("SELECT * FROM domains WHERE id = ?").get(Number(id));
  if (!domain) return NextResponse.json({ error: "Not found" }, { status: 404 });

  await new Promise((r) => setTimeout(r, 700)); // feels like a real DNS check

  db.prepare(
    "UPDATE domains SET status = 'verified', verified_at = datetime('now') WHERE id = ?"
  ).run(Number(id));

  return NextResponse.json({ ok: true, status: "verified" });
}
