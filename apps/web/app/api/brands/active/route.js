import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

/* Switch the active white-label brand (stored in a cookie,7 days). */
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
  const brand = await db.get("SELECT id FROM brands WHERE id = ?", [Number(body.id)]);
  if (!brand) return NextResponse.json({ error: "Brand not found" }, { status: 404 });

  const res = NextResponse.json({ ok: true, id: brand.id });
  res.cookies.set("melaj_brand", String(brand.id), {
    path: "/",
    maxAge: 7 * 86400,
    sameSite: "lax",
  });
  return res;
}
