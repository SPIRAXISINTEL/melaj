import { getDb } from "@/lib/db";
import ReportsClient from "@/components/reports-client";

export const metadata = { title: "Reports" };

export default async function ReportsPage() {
  const db = await getDb();
  const runs = await db.all(
    "SELECT * FROM verification_runs ORDER BY id DESC LIMIT 50"
  );
  const reports = await db.all(
    `SELECT r.id, r.test_id, r.name, r.grade, r.score, r.spam_engine, r.spam_score, r.created_at,
            t.subject, t.placement, s.email AS seed_email, s.provider
     FROM deliverability_reports r
     LEFT JOIN inbox_tests t ON t.id = r.test_id
     LEFT JOIN inbox_seeds s ON s.id = t.seed_id
     ORDER BY r.id DESC LIMIT 50`
  );

  return <ReportsClient runs={runs} reports={reports} />;
}
