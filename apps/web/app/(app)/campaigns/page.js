import Link from "next/link";
import { getCampaigns, getSettings } from "@/lib/db";
import CampaignsTable from "@/components/campaigns-table";

export const metadata = { title: "Campaigns" };

export default async function CampaignsPage() {
  // fire due scheduled campaigns first so this list shows them as sent
  const { maybeRunDueCampaigns } = await import("@/lib/scheduler");
  await maybeRunDueCampaigns();

  const campaigns = await getCampaigns();
  const s = await getSettings();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Campaigns</h1>
          <p className="mt-1 text-sm text-muted">
            Newsletters, promotions and lifecycle email — sent from{" "}
            <span className="font-semibold text-ink-soft">{s.sender_email}</span>
          </p>
        </div>
        <Link href="/campaigns/new" className="btn btn-primary">
          + New campaign
        </Link>
      </div>

      <CampaignsTable campaigns={campaigns} />
    </div>
  );
}
