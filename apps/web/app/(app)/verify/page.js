import Link from "next/link";
import { getDb, getLists, getCampaigns } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import VerifyRunner from "@/components/verify-runner";

export const metadata = { title: "MailVerifier" };

export default async function VerifyPage() {
  const db = await getDb();
  const user = await getCurrentUser();
  const lists = await getLists();
  const campaigns = await getCampaigns();

  const runs = await db.all(
    "SELECT * FROM verification_runs ORDER BY id DESC LIMIT 20"
  );

  const engines = [
    { name: "Reacher", ok: !!process.env.REACHER_URL, detail: process.env.REACHER_URL || "builtin SMTP pipeline" },
    { name: "Rspamd", ok: !!process.env.RSPAMD_URL, detail: process.env.RSPAMD_URL || "heuristic rules" },
    { name: "SpamAssassin", ok: !!process.env.SPAMASSASSIN_URL, detail: process.env.SPAMASSASSIN_URL || "heuristic rules" },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            MailVerifier <span className="text-muted">· pre-send analysis</span>
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Verify addresses (syntax → MX → SMTP/Reacher), check DNS
            authentication and spam-score your content <em>before</em> you send.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {engines.map((e) => (
            <span
              key={e.name}
              title={e.detail}
              className={`badge ${e.ok ? "badge-green" : "badge-gray"} badge-plain`}
            >
              {e.ok ? "●" : "○"} {e.name}
            </span>
          ))}
          <Link href="/reports" className="btn btn-secondary !py-2 text-xs">
            All reports →
          </Link>
        </div>
      </div>

      <VerifyRunner
        lists={lists}
        campaigns={campaigns.filter((c) => c.status !== "sent" || true)}
        initialRuns={runs}
        userName={user?.name}
      />
    </div>
  );
}
