import Link from "next/link";
import { getLists, getSettings } from "@/lib/db";
import CampaignForm from "@/components/campaign-form";
import { TEMPLATES } from "@/lib/templates";

export const metadata = { title: "New campaign" };

export default async function NewCampaignPage({ searchParams }) {
  const sp = await searchParams;
  const lists = await getLists();
  const s = await getSettings();
  const template = TEMPLATES.find((t) => t.id === sp?.template);

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Link
          href="/campaigns"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface text-ink-soft hover:bg-[var(--color-hover)]"
          aria-label="Back to campaigns"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4">
            <path d="m14 6-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Link>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">New campaign</h1>
          <p className="text-sm text-muted">
            {template ? `Starting from “${template.name}” template` : "Compose, choose an audience, and deliver."}
          </p>
        </div>
      </div>

      <CampaignForm
        lists={lists}
        defaults={{ sender_name: s.sender_name, sender_email: s.sender_email }}
        initialBody={template?.body || ""}
      />
    </div>
  );
}
