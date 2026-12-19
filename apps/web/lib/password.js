/* Password hashing — runs on Node AND Cloudflare Workers.
 *
 * New hashes use PBKDF2-SHA256 via WebCrypto (30k iterations by default —
 * see iterations() below for the Workers CPU/cap rationale):
 *
 *     pbkdf2-sha256$<iterations>$<hex>
 *
 * Legacy hashes (raw hex, scrypt) still verify on runtimes that ship scrypt
 * (local/Docker demo databases created before the Workers port).
 */
import crypto from "crypto";

const DEFAULT_ITERATIONS = 30000;
const MAX_ITERATIONS = 100000; // workerd production cap (workerd#1346) — never exceed
const PREFIX = "pbkdf2-sha256";

/* Iteration budget for Cloudflare Workers Free (10 ms CPU/request):
 * workerd HARD-CAPS crypto.subtle at 100k iterations in production, and
 * 100k ≈ 22 ms measured CPU blows the 10 ms budget — so the default is 30k
 * (≈6–8 ms). Override with PBKDF2_ITERATIONS (clamped to the cap). The count
 * is stored inside each hash, so verify() always uses the original value. */
function iterations() {
  const n = Number(process.env.PBKDF2_ITERATIONS);
  if (Number.isFinite(n) && n >= 1000) return Math.min(Math.round(n), MAX_ITERATIONS);
  return DEFAULT_ITERATIONS;
}

export function createSalt() {
  return crypto.randomBytes(16).toString("hex");
}

function toHex(arrayBuffer) {
  return [...new Uint8Array(arrayBuffer)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function pbkdf2Hex(password, salt, iterations) {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error("WebCrypto unavailable on this runtime");
  const enc = new TextEncoder();
  const key = await subtle.importKey(
    "raw",
    enc.encode(String(password)),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await subtle.deriveBits(
    { name: "PBKDF2", salt: enc.encode(String(salt)), iterations, hash: "SHA-256" },
    key,
    512
  );
  return toHex(bits);
}

/** Constant-time string compare (no crypto.timingSafeEqual dependency — Buffers differ per runtime). */
function ctEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function hashPassword(password, salt) {
  const iters = iterations();
  const hex = await pbkdf2Hex(password, salt, iters);
  return `${PREFIX}$${iters}$${hex}`;
}

export async function verifyPassword(password, salt, stored) {
  if (!stored || !salt) return false;

  if (stored.startsWith(`${PREFIX}$`)) {
    const parts = stored.split("$");
    const iterations = Number(parts[1]) || DEFAULT_ITERATIONS;
    try {
      const calc = await pbkdf2Hex(password, salt, iterations);
      return ctEqual(calc, parts[2] || "");
    } catch {
      return false;
    }
  }

  // legacy scrypt hash (Node/Docker only)
  try {
    if (typeof crypto.scryptSync !== "function") return false;
    const calc = crypto.scryptSync(String(password), salt, 64).toString("hex");
    return ctEqual(calc, stored);
  } catch {
    return false;
  }
}
