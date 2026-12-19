import { getDb } from "@/lib/db";
import InboxLabClient from "@/components/inbox-lab-client";

export const metadata = { title: "Inbox Lab" };

export default async function InboxLabPage() {
  const db = await getDb();
  const seeds = await db.all("SELECT * FROM inbox_seeds ORDER BY id");
  const tests = await db.all(
    `SELECT t.*, s.email AS seed_email, s.provider, r.grade, r.score AS report_score
     FROM inbox_tests t
     LEFT JOIN inbox_seeds s ON s.id = t.seed_id
     LEFT JOIN deliverability_reports r ON r.id = t.report_id
     ORDER BY t.id DESC LIMIT 100`
  );
  const smtpLive = !!(process.env.SMTP_HOST && process.env.SMTP_PORT);

  return (
    <InboxLabClient seeds={seeds} tests={tests} smtpLive={smtpLive} />
  );
}
