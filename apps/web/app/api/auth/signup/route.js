import { NextResponse } from "next/server";
import { getDb, isoNow } from "@/lib/db";
import { createSalt, hashPassword } from "@/lib/password";
import { signSession, SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth";
import { isValidEmail } from "@/lib/util";

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const name = String(body.name || "").trim();
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");

  if (!name) return NextResponse.json({ error: "Name is required" }, { status: 400 });
  if (!isValidEmail(email))
    return NextResponse.json({ error: "Enter a valid email" }, { status: 400 });
  if (password.length < 6)
    return NextResponse.json({ error: "Password must be at least 6 characters" }, { status: 400 });

  const db = await getDb();
  const existing = await db.get("SELECT id FROM users WHERE email = ?", [email]);
  if (existing)
    return NextResponse.json({ error: "An account with this email already exists" }, { status: 409 });

  const salt = createSalt();
  const hash = await hashPassword(password, salt);
  const info = await db.insert(
    "INSERT INTO users (email, name, password_hash, salt, created_at) VALUES (?, ?, ?, ?, ?)",
    [email, name, hash, salt, isoNow()]
  );

  const res = NextResponse.json({ ok: true, user: { id: info.lastInsertRowid, email, name } });
  res.cookies.set(SESSION_COOKIE, await signSession(info.lastInsertRowid), sessionCookieOptions());
  return res;
}
