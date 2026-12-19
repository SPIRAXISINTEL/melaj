import { NextResponse } from "next/server";
import { getDb, isoNow } from "@/lib/db";

/* Click redirect — records the click, then forwards to the target URL. */
export async function GET(request, { params }) {
  const { cid } = await params;
  const campaignId = Number(cid);
  const url = new URL(request.url).searchParams.get("u") || "";

  let target = url;
  try {
    const parsed = new URL(url);
    if (!/^https?:$/.test(parsed.protocol)) target = "/";
  } catch {
    target = "/";
  }

  if (campaignId && target) {
    try {
      const db = await getDb();
      await db.run(
        "INSERT INTO tracking_events (campaign_id, type, url, subscriber, user_agent, created_at) VALUES (?, 'click', ?, '', ?, ?)",
        [
          campaignId,
          target.slice(0, 1000),
          (request.headers.get("user-agent") || "").slice(0, 300),
          isoNow(),
        ]
      );
    } catch {
      /* never break the redirect */
    }
  }

  return NextResponse.redirect(target || "/", 302);
}
