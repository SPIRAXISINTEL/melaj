import { getDb, isoNow } from "@/lib/db";
import { PIXEL_GIF, verifyCidSig } from "@melaj/engines";

/* Open-tracking pixel.
 *
 * The path is `<campaignId>.<hmac>.gif` — the HMAC (signCid in
 * @melaj/engines, keyed by TRACKING_SECRET with MELAJ_SECRET fallback) is
 * verified before anything is recorded, so a forged /api/track/open/<id>
 * can't inflate stats. The pixel is returned either way (never break
 * email clients), and an invalid signature records nothing.
 */
export async function GET(request, { params }) {
  const { cid } = await params;
  const m = /^(\d+)\.([0-9a-f]+)\.gif$/.exec(String(cid || ""));
  if (!m) {
    return new Response(PIXEL_GIF, {
      status: 200,
      headers: { "content-type": "image/gif", "cache-control": "no-store" },
    });
  }
  const campaignId = Number(m[1]);

  try {
    const db = await getDb(); // hydrates Worker env (secrets) before verifying
    if (verifyCidSig(campaignId, m[2])) {
      await db.run(
        "INSERT INTO tracking_events (campaign_id, type, url, subscriber, user_agent, created_at) VALUES (?, 'open', '', '', ?, ?)",
        [
          campaignId,
          (request.headers.get("user-agent") || "").slice(0, 300),
          isoNow(),
        ]
      );
    }
  } catch {
    /* never break the pixel */
  }

  return new Response(PIXEL_GIF, {
    status: 200,
    headers: { "content-type": "image/gif", "cache-control": "no-store" },
  });
}
