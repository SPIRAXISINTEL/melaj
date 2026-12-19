import { NextResponse } from "next/server";
import { runDueCampaignsForCron } from "@/lib/scheduler";

/* Due-campaign processor (see lib/scheduler.js).
 *
 * Safe to expose: it only sends campaigns whose scheduled_at has already
 * passed (cannot fire early), is idempotent (already-sent campaigns are
 * refused), does one cheap SELECT when nothing is due, and enforces a 30s
 * minimum gap per isolate. The app also runs this logic lazily on
 * dashboard/campaigns visits, so no external setup is required — but for
 * exact timing point a pinger (cron-job.org, GitHub Actions schedule, …)
 * at this URL once a minute:
 *   GET https://<your-worker>/api/cron/scheduled
 */
async function handle() {
  try {
    const r = await runDueCampaignsForCron();
    return NextResponse.json({ ok: true, ...r });
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e.message || e) }, { status: 500 });
  }
}

export async function GET() {
  return handle();
}

export async function POST() {
  return handle();
}
