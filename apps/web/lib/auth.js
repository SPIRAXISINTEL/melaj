import crypto from "crypto";
import { cookies } from "next/headers";
import { getDb } from "./db";
import { hashPassword, createSalt, verifyPassword } from "./password";

export { hashPassword, createSalt, verifyPassword };

const SECRET = process.env.MELAJ_SECRET || "melaj-dev-secret-change-in-production";
export const SESSION_COOKIE = "melaj_session";
const SESSION_DAYS = 7;

function hmac(payload) {
  return crypto.createHmac("sha256", SECRET).update(payload).digest("hex");
}

export function signSession(userId) {
  const exp = Date.now() + SESSION_DAYS * 86400000;
  const payload = `${userId}.${exp}`;
  return `${payload}.${hmac(payload)}`;
}

export function verifySession(token) {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [userId, exp, sig] = parts;
  const expected = hmac(`${userId}.${exp}`);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  if (Number(exp) < Date.now()) return null;
  return Number(userId);
}

export async function getCurrentUser() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  const userId = verifySession(token);
  if (!userId) return null;
  const db = await getDb();
  const user = await db.get(
    "SELECT id, email, name, created_at FROM users WHERE id = ?",
    [userId]
  );
  return user || null;
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  };
}
