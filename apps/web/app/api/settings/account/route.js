import { NextResponse } from "next/server";
import { getDb, isoNow } from "@/lib/db";
import { getCurrentUser, verifyPassword } from "@/lib/auth";
import { createSalt, hashPassword } from "@/lib/password";
import { isValidEmail } from "@/lib/util";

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
  const row = await db.get("SELECT * FROM users WHERE id = ?", [user.id]);
  if (!row) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const name = typeof body.name === "string" ? body.name.trim() : row.name;
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : row.email;

  if (!name) return NextResponse.json({ error: "Name cannot be empty" }, { status: 400 });
  if (!isValidEmail(email))
    return NextResponse.json({ error: "Enter a valid email" }, { status: 400 });

  const dupe = await db.get("SELECT id FROM users WHERE email = ? AND id != ?", [
    email,
    user.id,
  ]);
  if (dupe) return NextResponse.json({ error: "Email already in use" }, { status: 409 });

  /* optional password change */
  if (body.password) {
    const current = String(body.current_password || "");
    if (!(await verifyPassword(current, row.salt, row.password_hash))) {
      return NextResponse.json({ error: "Current password is incorrect" }, { status: 400 });
    }
    if (String(body.password).length < 6) {
      return NextResponse.json({ error: "New password must be at least 6 characters" }, { status: 400 });
    }
    const salt = createSalt();
    const newHash = await hashPassword(body.password, salt);
    await db.run("UPDATE users SET password_hash = ?, salt = ? WHERE id = ?", [
      newHash,
      salt,
      user.id,
    ]);
  }

  await db.run("UPDATE users SET name = ?, email = ? WHERE id = ?", [name, email, user.id]);
  return NextResponse.json({ ok: true, updated_at: isoNow() });
}
