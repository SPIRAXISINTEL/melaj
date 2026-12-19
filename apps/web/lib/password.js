/* Password hashing — runs on Node AND Cloudflare Workers.
 *
 * New hashes use PBKDF2-SHA256 via WebCrypto (210k iterations, OWASP-recommended
 * for the Workers runtime where scryptSync does not exist):
 *
 *     pbkdf2-sha256$<iterations>$<hex>
 *
 * Legacy hashes (raw hex, scrypt) still verify on runtimes that ship scrypt
 * (local/Docker demo databases created before the Workers port).
 */
import crypto from "crypto";

const ITERATIONS = 210000;
const PREFIX = "pbkdf2-sha256";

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
  const hex = await pbkdf2Hex(password, salt, ITERATIONS);
  return `${PREFIX}$${ITERATIONS}$${hex}`;
}

export async function verifyPassword(password, salt, stored) {
  if (!stored || !salt) return false;

  if (stored.startsWith(`${PREFIX}$`)) {
    const parts = stored.split("$");
    const iterations = Number(parts[1]) || ITERATIONS;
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
