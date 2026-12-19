"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "./toast";
import { formatDate, formatNumber, formatDateTime, relativeDay } from "@/lib/util";

const TABS = [
  { id: "all", label: "All" },
  { id: "draft", label: "Drafts" },
  { id: "scheduled", label: "Scheduled" },
  { id: "sent", label: "Sent" },
];

const STATUS_BADGE = {
  draft: "badge-gray",
  scheduled: "badge-amber",
  sent: "badge-green",
};

export default function CampaignsTable({ campaigns }) {
  const router = useRouter();
  const [tab, setTab] = useState("all");
  const [busyId, setBusyId] = useState(null);

  const rows = useMemo(
    () => (tab === "all" ? campaigns : campaigns.filter((c) => c.status === tab)),
    [campaigns, tab]
  );

  const counts = useMemo(() => {
    const c = { all: campaigns.length, draft: 0, scheduled: 0, sent: 0 };
    campaigns.forEach((x) => (c[x.status] = (c[x.status] || 0) + 1));
    return c;
  }, [campaigns]);

  async function sendNow(c) {
    if (!confirm(`Send "${c.name}" to ${c.list_name || "all subscribers"} now?`)) return;
    setBusyId(c.id);
    try {
      const res = await fetch(`/api/campaigns/${c.id}/send`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Send failed");
      toast(`Sent to ${formatNumber(data.sent)} subscribers 🚀`, "success");
      router.refresh();
    } catch (e) {
      toast(e.message, "error");
    } finally {
      setBusyId(null);
    }
  }

  async function remove(c) {
    if (!confirm(`Delete "${c.name}"? This cannot be undone.`)) return;
    setBusyId(c.id);
    try {
      const res = await fetch(`/api/campaigns/${c.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");
      toast("Campaign deleted");
      router.refresh();
    } catch (e) {
      toast(e.message, "error");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="card overflow-hidden">
      {/* tabs */}
      <div className="flex items-center gap-1 border-b border-line px-4 pt-3">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`relative rounded-t-lg px-3.5 py-2.5 text-[13px] font-bold transition ${
              tab === t.id ? "text-ink" : "text-muted hover:text-ink-soft"
            }`}
          >
            {t.label}
            <span className="ml-1.5 text-[11px] font-bold text-muted">
              {counts[t.id] ?? 0}
            </span>
            {tab === t.id && (
              <span
                className="absolute inset-x-2 bottom-0 h-[3px] rounded-t-full"
                style={{
                  background:
                    "linear-gradient(90deg, var(--color-brand-from), var(--color-brand-to))",
                }}
              />
            )}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <div className="grid-dots m-4 rounded-2xl border border-dashed border-line-strong py-14 text-center">
          <p className="text-sm font-bold text-ink">No {tab === "all" ? "" : tab + " "}campaigns</p>
          <p className="mt-1 text-xs text-muted">
            Create a campaign to start reaching your audience.
          </p>
          <Link href="/campaigns/new" className="btn btn-primary mt-4 inline-flex !py-2.5 text-xs">
            + New campaign
          </Link>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table min-w-[860px]">
            <thead>
              <tr>
                <th>Campaign</th>
                <th>Audience</th>
                <th>Status</th>
                <th>Delivered</th>
                <th>Open rate</th>
                <th>Date</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link
                      href={`/campaigns/${c.id}`}
                      className="block font-bold text-ink hover:underline"
                      style={{ textDecorationColor: "var(--color-brand)" }}
                    >
                      {c.name}
                    </Link>
                    <span className="mt-0.5 block max-w-[280px] truncate text-xs text-muted">
                      {c.subject}
                    </span>
                  </td>
                  <td className="whitespace-nowrap font-semibold">
                    {c.list_name || (
                      <span className="text-muted">All contacts</span>
                    )}
                  </td>
                  <td>
                    <span className={`badge ${STATUS_BADGE[c.status]}`}>
                      {c.status[0].toUpperCase() + c.status.slice(1)}
                    </span>
                  </td>
                  <td className="whitespace-nowrap font-semibold tabular-nums">
                    {c.sent_count ? formatNumber(c.sent_count) : "—"}
                  </td>
                  <td>
                    {c.status === "sent" ? (
                      <div className="flex items-center gap-2">
                        <div className="progress-track w-16">
                          <div
                            className="progress-fill"
                            style={{ width: `${Math.min(100, c.open_rate * 2)}%` }}
                          />
                        </div>
                        <span className="text-xs font-bold tabular-nums text-ink">
                          {c.open_rate}%
                        </span>
                      </div>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap text-xs font-semibold">
                    {c.status === "sent" && c.sent_at
                      ? formatDate(c.sent_at)
                      : c.status === "scheduled" && c.scheduled_at
                        ? relativeDay(c.scheduled_at)
                        : formatDate(c.created_at)}
                    {c.status === "scheduled" && c.scheduled_at && (
                      <span className="block text-[11px] font-normal text-muted">
                        {formatDateTime(c.scheduled_at).split(", ")[1]}
                      </span>
                    )}
                  </td>
                  <td>
                    <div className="flex items-center justify-end gap-1.5">
                      {c.status !== "sent" && (
                        <button
                          onClick={() => sendNow(c)}
                          disabled={busyId === c.id}
                          className="btn btn-primary !px-3.5 !py-2 !text-xs"
                        >
                          {busyId === c.id ? "Sending…" : "Send now"}
                        </button>
                      )}
                      <Link
                        href={`/campaigns/${c.id}`}
                        className="btn btn-ghost !px-2.5 !py-2 !text-xs"
                      >
                        View
                      </Link>
                      <button
                        onClick={() => remove(c)}
                        disabled={busyId === c.id}
                        className="btn btn-ghost !px-2 !py-2 text-muted hover:!text-[var(--color-danger)]"
                        aria-label="Delete campaign"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4">
                          <path d="M5 7h14M10 7V5a1.5 1.5 0 0 1 1.5-1.5h1A1.5 1.5 0 0 1 14 5v2m-7 0 .8 11a2 2 0 0 0 2 1.9h2.4a2 2 0 0 0 2-1.9L16 7M10 11v6m4-6v6" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
