import { getDb, isoNow } from "./db";
import { sendCampaign } from "./send";

/* Due-campaign scheduler.
 *
 * The OpenNext Cloudflare adapter has no scheduled()/cron support, so this
 * runs two ways:
 *   1. Lazily — dashboard/campaigns page loads call maybeRunDueCampaigns()
 *      (throttled to once per 60s per isolate: steady-state cost is zero,
 *      one cheap SELECT when the window opens).
 *   2. Externally — GET/POST /api/cron/scheduled, safe to point a pinger at
 *      (cron-job.org etc.): it only ever sends campaigns whose scheduled_at
 *      has already passed, is idempotent (sendCampaign refuses status
 *      'sent'), and returns immediately when nothing is due.
 *
 * Timestamps are UTC end-to-end: the form converts datetime-local → ISO, the
 * API stores "YYYY-MM-DD HH:MM:SS" UTC, isoNow() is UTC — plain string
 * comparison is therefore correct.
 */

const THROTTLE_MS = 60_000;
const CRON_MIN_GAP_MS = 30_000;
let lastLazyRun = 0;
let lastCronRun = 0;

export async function runDueCampaigns() {
  const db = await getDb();
  const due = await db.all(
    `SELECT id FROM campaigns
      WHERE status = 'scheduled'
        AND scheduled_at IS NOT NULL AND scheduled_at != ''
        AND scheduled_at <= ?
      ORDER BY scheduled_at
      LIMIT 10`,
    [isoNow()]
  );
  const results = [];
  for (const c of due) {
    try {
      const r = await sendCampaign(c.id);
      results.push(r.error ? { id: c.id, ok: false, error: r.error } : { id: c.id, ok: true, sent: r.sent });
    } catch (e) {
      results.push({ id: c.id, ok: false, error: String(e.message || e) });
      console.warn(`[scheduler] campaign ${c.id} failed:`, e.message);
    }
  }
  return { due: due.length, results };
}

/** Page-load hook — throttled, errors swallowed (never break a page render). */
export async function maybeRunDueCampaigns() {
  const now = Date.now();
  if (now - lastLazyRun < THROTTLE_MS) return null;
  lastLazyRun = now;
  try {
    return await runDueCampaigns();
  } catch (e) {
    console.warn("[scheduler]:", e.message);
    return null;
  }
}

/** /api/cron/scheduled — same work with a short gap so pingers are cheap. */
export async function runDueCampaignsForCron() {
  const now = Date.now();
  if (now - lastCronRun < CRON_MIN_GAP_MS) return { skipped: true };
  lastCronRun = now;
  return runDueCampaigns();
}
