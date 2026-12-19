import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { createSalt, hashPassword } from "@/lib/password";
import { signSession, SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth";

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
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return NextResponse.json({ error: "Enter a valid email" }, { status: 400 });
  if (password.length < 6)
    return NextResponse.json({ error: "Password must be at least 6 characters" }, { status: 400 });

  const db = getDb();
  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
  if (existing)
    return NextResponse.json({ error: "An account with this email already exists" }, { status: 409 });

  const salt = createSalt();
  const info = db
    .prepare("INSERT INTO users (email, name, password_hash, salt) VALUES (?, ?, ?, ?)")
    .run(email, name, hashPassword(password, salt), salt);

  const res = NextResponse.json({ ok: true, user: { id: info.lastInsertRowid, email, name } });
  res.cookies.set(SESSION_COOKIE, signSession(info.lastInsertRowid), sessionCookieOptions());
  return res;
}
