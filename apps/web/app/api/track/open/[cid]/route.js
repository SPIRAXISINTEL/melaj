import { NextResponse } from "next/server";
import { getDb, isoNow } from "@/lib/db";
import { PIXEL_GIF } from "@melaj/engines";

/* 1×1 open pixel — records a real open event. */
export async function GET(request, { params }) {
  const { cid } = await params;
  const campaignId = Number(String(cid).replace(/\.gif$/, ""));
  if (campaignId) {
    try {
      const db = await getDb();
      await db.run(
        "INSERT INTO tracking_events (campaign_id, type, url, subscriber, user_agent, created_at) VALUES (?, 'open', '', '', ?, ?)",
        [campaignId, (request.headers.get("user-agent") || "").slice(0, 300), isoNow()]
      );
    } catch {
      /* tracking must never break image loading */
    }
  }
  return new NextResponse(PIXEL_GIF, {
    headers: {
      "Content-Type": "image/gif",
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  });
}
