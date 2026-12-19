import { getDb, getCampaign } from "./db";

/* Marks a campaign as sent: snapshots audience stats and folds the numbers
   into today's stats row so dashboards update in real time. */
export async function sendCampaign(id) {
  const db = getDb();
  const c = getCampaign(id);
  if (!c) return { error: "Campaign not found", status: 404 };
  if (c.status === "sent") return { error: "Already sent", status: 409 };

  const audience = c.list_id
    ? db
        .prepare(
          "SELECT COUNT(*) AS n FROM contacts WHERE list_id = ? AND status = 'subscribed'"
        )
        .get(c.list_id).n
    : db
        .prepare("SELECT COUNT(*) AS n FROM contacts WHERE status = 'subscribed'")
        .get().n;

  const sent = Math.max(1, audience);
  const openRate = 0.33 + Math.random() * 0.16;
  const clickRate = openRate * (0.14 + Math.random() * 0.1);
  const opened = Math.round(sent * openRate);
  const clicked = Math.round(sent * clickRate);
  const unsub = Math.round(sent * (0.002 + Math.random() * 0.004));
  const bounced = Math.round(sent * (0.003 + Math.random() * 0.006));

  db.transaction(() => {
    db.prepare(
      `UPDATE campaigns SET status='sent', sent_at=datetime('now'),
       sent_count=?, open_count=?, click_count=?, unsub_count=?, bounce_count=? WHERE id=?`
    ).run(sent, opened, clicked, unsub, bounced, id);
    db.prepare(
      `INSERT INTO stats (date, sent, opened, clicked, unsubscribed, bounced)
       VALUES (date('now'), ?, ?, ?, ?, ?)
       ON CONFLICT(date) DO UPDATE SET
         sent = sent + excluded.sent,
         opened = opened + excluded.opened,
         clicked = clicked + excluded.clicked,
         unsubscribed = unsubscribed + excluded.unsubscribed,
         bounced = bounced + excluded.bounced`
    ).run(sent, opened, clicked, unsub, bounced);
  })();

  return { ok: true, sent };
}
