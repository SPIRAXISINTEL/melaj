import Link from "next/link";
import { notFound } from "next/navigation";
import { getCampaign, getDb, getSettings } from "@/lib/db";
import { formatDateTime, formatDate, formatNumber, relativeDay, pct } from "@/lib/util";
import SendNowButton from "@/components/send-now-button";
import DeleteCampaignButton from "@/components/delete-campaign-button";
import PreSendCheck from "@/components/pre-send-check";
import CampaignEditor from "@/components/campaign-editor";

export const metadata = { title: "Campaign" };

export default async function CampaignDetailPage({ params }) {
  const { id } = await params;
  const c = await getCampaign(Number(id));
  if (!c) notFound();

  const s = await getSettings();
  const db = await getDb();
  const audience = c.list_id
    ? (
        await db.get(
          "SELECT COUNT(*) AS n FROM contacts WHERE list_id = ? AND status = 'subscribed'",
          [c.list_id]
        )
      ).n
    : (await db.get("SELECT COUNT(*) AS n FROM contacts WHERE status = 'subscribed'")).n;

  const isSent = c.status === "sent";
  const tracked = await db.get(
    `SELECT SUM(CASE WHEN type = 'open' THEN 1 ELSE 0 END) AS opens,
            SUM(CASE WHEN type = 'click' THEN 1 ELSE 0 END) AS clicks
     FROM tracking_events WHERE campaign_id = ?`,
    [c.id]
  );
  const stats = [
    { label: "Delivered", value: formatNumber(c.sent_count), sub: `${pct(c.sent_count - c.bounce_count, c.sent_count || 1)} inbox` },
    { label: "Open rate", value: `${c.open_rate}%`, sub: `${formatNumber(c.open_count)} opens` },
    { label: "Click rate", value: `${c.click_rate}%`, sub: `${formatNumber(c.click_count)} clicks` },
    { label: "Unsubscribed", value: formatNumber(c.unsub_count), sub: `${pct(c.unsub_count, c.sent_count || 1)} of sent` },
  ];

  return (
    <div className="space-y-5">
      {/* header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <Link
            href="/campaigns"
            className="mt-1 flex h-9 w-9 flex-none items-center justify-center rounded-full border border-line bg-surface text-ink-soft hover:bg-[var(--color-hover)]"
            aria-label="Back to campaigns"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4">
              <path d="m14 6-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight">{c.name}</h1>
              <span
                className={`badge ${
                  c.status === "sent"
                    ? "badge-green"
                    : c.status === "scheduled"
                      ? "badge-amber"
                      : "badge-gray"
                }`}
              >
                {c.status[0].toUpperCase() + c.status.slice(1)}
              </span>
            </div>
            <p className="mt-1 max-w-2xl text-sm text-muted">
              <span className="font-semibold text-ink-soft">Subject:</span>{" "}
              {c.subject}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {c.status !== "sent" && (
            <CampaignEditor
              campaign={{
                id: c.id,
                name: c.name,
                subject: c.subject,
                body: c.body,
              }}
            />
          )}
          {c.status !== "sent" && <PreSendCheck campaignId={c.id} />}
          {c.status !== "sent" && (
            <SendNowButton
              id={c.id}
              label={c.status === "scheduled" ? "Send now instead" : "Send now"}
            />
          )}
          <DeleteCampaignButton id={c.id} name={c.name} />
        </div>
      </div>

      {/* meta chips */}
      <div className="flex flex-wrap gap-2 text-xs font-semibold text-ink-soft">
        <span className="rounded-full border border-line bg-surface px-3 py-1.5">
          👤 {c.list_name || "All subscribed contacts"}
          <span className="text-muted"> · {formatNumber(audience)} subscribers</span>
        </span>
        <span className="rounded-full border border-line bg-surface px-3 py-1.5">
          ✉️ {c.from_name} &lt;{c.from_email || s.sender_email}&gt;
        </span>
        <span className="rounded-full border border-line bg-surface px-3 py-1.5">
          {isSent
            ? `🚀 Sent ${formatDateTime(c.sent_at)}`
            : c.status === "scheduled"
              ? `⏰ ${relativeDay(c.scheduled_at)} · ${formatDateTime(c.scheduled_at)}`
              : `📝 Created ${formatDate(c.created_at)}`}
        </span>
      </div>

      {/* sent stats */}
      {isSent && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map((st) => (
            <div key={st.label} className="card card-pad">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                {st.label}
              </p>
              <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums">
                {st.value}
              </p>
              <p className="mt-1 text-xs text-muted">{st.sub}</p>
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* preview */}
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <div>
              <h2 className="section-title">Preview</h2>
              <p className="section-sub">Rendered exactly as recipients see it.</p>
            </div>
            <span className="rounded-full bg-[var(--color-hover)] px-2.5 py-1 text-[11px] font-bold text-muted">
              HTML
            </span>
          </div>
          <iframe
            title="Campaign preview"
            srcDoc={c.body || "<p style='font-family:sans-serif;padding:24px'>No content yet.</p>"}
            sandbox=""
            className="h-[460px] w-full border-0 bg-[var(--color-hover)]"
          />
        </section>

        {/* side rail */}
        <div className="space-y-5">
          <section className="card card-pad">
            <h2 className="section-title mb-3.5">Performance</h2>
            {isSent ? (
              <ul className="space-y-3.5">
                {[
                  { label: "Opens", value: c.open_count, max: c.sent_count, color: "#e93bf5" },
                  { label: "Clicks", value: c.click_count, max: c.sent_count, color: "var(--color-warning)" },
                  { label: "Unsubscribes", value: c.unsub_count, max: c.sent_count, color: "#94a3b8" },
                  { label: "Bounces", value: c.bounce_count, max: c.sent_count, color: "var(--color-danger)" },
                  ...(tracked?.opens || tracked?.clicks
                    ? [
                        {
                          label: `Tracked live (${tracked.opens || 0} pixel · ${tracked.clicks || 0} clicks)`,
                          value: (tracked.opens || 0) + (tracked.clicks || 0),
                          max: c.sent_count,
                          color: "var(--color-success)",
                        },
                      ]
                    : []),
                ].map((row) => (
                  <li key={row.label}>
                    <div className="mb-1.5 flex items-baseline justify-between text-xs">
                      <span className="font-semibold text-ink-soft">{row.label}</span>
                      <span className="font-bold tabular-nums text-ink">
                        {formatNumber(row.value)}{" "}
                        <span className="font-medium text-muted">
                          ({pct(row.value, row.max || 1)})
                        </span>
                      </span>
                    </div>
                    <div className="progress-track">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(2, (row.value / (row.max || 1)) * 100)}%`,
                          background: row.color,
                        }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="grid-dots rounded-xl border border-dashed border-line-strong py-8 text-center">
                <p className="text-sm font-semibold text-ink-soft">Not sent yet</p>
                <p className="mt-1 px-4 text-xs text-muted">
                  Stats appear here as soon as the campaign goes out.
                </p>
              </div>
            )}
          </section>

          <section className="card card-pad">
            <h2 className="section-title mb-2">Tips</h2>
            <ul className="space-y-2.5 text-[13px] text-ink-soft">
              <li className="flex gap-2">
                <span style={{ color: "var(--color-brand)" }}>◆</span>
                Subject lines under 60 characters get higher open rates.
              </li>
              <li className="flex gap-2">
                <span style={{ color: "var(--color-brand)" }}>◆</span>
                Send to an engaged segment to protect your reputation score.
              </li>
              <li className="flex gap-2">
                <span style={{ color: "var(--color-brand)" }}>◆</span>
                A/B test the preview text — it moves click rates the most.
              </li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
