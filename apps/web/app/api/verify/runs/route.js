import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = await getDb();
  const runs = await db.all(
    "SELECT * FROM verification_runs ORDER BY id DESC LIMIT 100"
  );
  return NextResponse.json({ runs });
}
