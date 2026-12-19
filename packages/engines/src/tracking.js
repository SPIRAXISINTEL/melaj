/* Open pixel + click wrapping for real campaign tracking.
 *
 * Tracking URLs carry an HMAC signature over the campaign id so a forged
 * `/api/track/open/<id>` can't be spammed to inflate stats. The signing
 * secret prefers TRACKING_SECRET (already set on the Worker — survives
 * deploys and session-key rotation) and falls back to MELAJ_SECRET, with a
 * shared dev fallback for local boot. Both the sender and the tracking
 * routes read the same chain, so pixels/links already sent stay valid.
 */

import crypto from "crypto";

export const PIXEL_PATH = "/api/track/open";

function baseUrl() {
  return (process.env.PUBLIC_BASE_URL || globalThis.__MELAJ_ENV?.PUBLIC_BASE_URL || "").replace(
    /\/$/,
    ""
  );
}

function trackingSecret() {
  return (
    process.env.TRACKING_SECRET ||
    globalThis.__MELAJ_ENV?.TRACKING_SECRET ||
    process.env.MELAJ_SECRET ||
    globalThis.__MELAJ_ENV?.MELAJ_SECRET ||
    "melaj-dev-secret-change-in-production"
  );
}

/** HMAC-SHA256 (hex) over the campaign id — deterministic, so stored URLs stay stable. */
export function signCid(campaignId) {
  return crypto.createHmac("sha256", trackingSecret()).update(String(campaignId)).digest("hex");
}

/** Constant-time signature check (same runtime-portable compare as auth.js) — fail closed. */
function ctEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function verifyCidSig(campaignId, sig) {
  if (!campaignId || !sig || typeof sig !== "string") return false;
  return ctEqual(sig, signCid(campaignId));
}

/** Inject a 1×1 open pixel and wrap http(s) links with the click tracker. */
export function injectTracking(html, campaignId, { clicks = true } = {}) {
  if (!html || !campaignId) return html;
  let out = html;
  const sig = signCid(campaignId);

  if (clicks && process.env.TRACK_CLICKS !== "false") {
    out = out.replace(
      /href\s*=\s*["'](https?:\/\/[^"']+)["']/gi,
      (match, url) =>
        `href="/api/track/click/${campaignId}.${sig}?u=${encodeURIComponent(url)}"`
    );
  }

  const base = baseUrl();
  const pixel = `<img src="${base}${PIXEL_PATH}/${campaignId}.${sig}.gif" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0" />`;
  if (/<\/body>/i.test(out)) out = out.replace(/<\/body>/i, `${pixel}</body>`);
  else out += pixel;

  return out;
}

/** 1×1 transparent GIF. */
export const PIXEL_GIF = Buffer.from(
  "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
  "base64"
);
