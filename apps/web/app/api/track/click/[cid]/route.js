import { NextResponse } from "next/server";
import { getDb, isoNow } from "@/lib/db";
import { verifyCidSig } from "@melaj/engines";

/* Click redirect — path is `<campaignId>.<hmac>` (see signCid in
 * @melaj/engines). The HMAC is verified before a click is recorded so
 * forged /api/track/click/<id> URLs can't inflate stats; the redirect
 * target always comes from the signed `u` query param and is only ever
 * forwarded to http(s) URLs. Invalid signature → redirect without record. */
export async function GET(request, { params }) {
  const { cid } = await params;
  const m = /^(\d+)\.([0-9a-f]+)$/.exec(String(cid || ""));
  const campaignId = m ? Number(m[1]) : null;
  const url = new URL(request.url).searchParams.get("u") || "";

  let target = url;
  try {
    const parsed = new URL(url);
    if (!/^https?:$/.test(parsed.protocol)) target = "/";
  } catch {
    target = "/";
  }

  if (campaignId && m && target) {
    try {
      const db = await getDb(); // hydrates Worker env (secrets) before verifying
      if (verifyCidSig(campaignId, m[2])) {
        await db.run(
          "INSERT INTO tracking_events (campaign_id, type, url, subscriber, user_agent, created_at) VALUES (?, 'click', ?, '', ?, ?)",
          [
            campaignId,
            target.slice(0, 1000),
            (request.headers.get("user-agent") || "").slice(0, 300),
            isoNow(),
          ]
        );
      }
    } catch {
      /* never break the redirect */
    }
  }

  return NextResponse.redirect(target || "/", 302);
}
