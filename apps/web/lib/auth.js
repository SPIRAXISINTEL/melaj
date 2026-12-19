import crypto from "crypto";
import { cookies } from "next/headers";
import { getDb } from "./db";
import { getCloudflareEnv } from "@melaj/db";
import { hashPassword, createSalt, verifyPassword } from "./password";

export { hashPassword, createSalt, verifyPassword };

export const SESSION_COOKIE = "melaj_session";
const SESSION_DAYS = 7;
const DEV_SECRET = "melaj-dev-secret-change-in-production";

/* The secret is resolved per call (never cached at module load): on Workers the
 * wrangler [vars]/secret may only become visible once the request context is up. */
async function resolveSecret() {
  if (process.env.MELAJ_SECRET) return process.env.MELAJ_SECRET;
  try {
    const env = await getCloudflareEnv();
    if (env) {
      // On Cloudflare a missing secret must FAIL the request — never fall
      // back to the public dev key (sessions would be forgeable).
      if (env.MELAJ_SECRET) return env.MELAJ_SECRET;
      throw new Error(
        "MELAJ_SECRET is not set on this Worker. Run: npx wrangler secret put MELAJ_SECRET (paste a random 32+ byte value)."
      );
    }
  } catch (e) {
    if (String(e?.message || "").includes("MELAJ_SECRET is not set")) throw e;
    /* off-Workers */
  }
  // Local development only — fresh unzips boot without any setup.
  return DEV_SECRET;
}

/** constant-time string compare (runtime-portable — no Buffer/timingSafeEqual) */
function ctEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function hmac(payload) {
  const secret = await resolveSecret();
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

export async function signSession(userId) {
  const exp = Date.now() + SESSION_DAYS * 86400000;
  const payload = `${userId}.${exp}`;
  return `${payload}.${await hmac(payload)}`;
}

export async function verifySession(token) {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [userId, exp, sig] = parts;
  const expected = await hmac(`${userId}.${exp}`);
  if (!ctEqual(sig, expected)) return null;
  if (Number(exp) < Date.now()) return null;
  return Number(userId);
}

export async function getCurrentUser() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  const userId = await verifySession(token);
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
