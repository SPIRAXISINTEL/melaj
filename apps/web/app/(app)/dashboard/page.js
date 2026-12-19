import Link from "next/link";
import {
  getDb,
  getAutomations,
  getDomains,
  getCampaigns,
  getStats,
  getSettings,
  isoDaysAgo,
} from "@/lib/db";
import { formatNumber, delta, relativeDay, formatDateTime, formatDate } from "@/lib/util";
import KpiCard from "@/components/kpi-card";
import { Gauge, PerformanceChart } from "@/components/charts";

const sum = (rows, key) => rows.reduce((a, r) => a + (r[key] || 0), 0);

const QUICK_ACTIONS = [
  {
    href: "/campaigns/new",
    label: "Create Campaign",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4">
        <path d="M4 10.5v3a1.5 1.5 0 0 0 1.5 1.5H8l7 4.5V6L8 10.5H5.5A1.5 1.5 0 0 0 4 12z" strokeLinejoin="round" />
        <path d="M18.5 9.5a4.5 4.5 0 0 1 0 5" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    href: "/contacts?import=1",
    label: "Import Contacts",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4">
        <path d="M12 4v11m0 0-4-4m4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    href: "/templates",
    label: "Design Template",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4">
        <rect x="3.5" y="4" width="17" height="16" rx="2.5" />
        <path d="M3.5 9h17M9 9v11" />
      </svg>
    ),
  },
  {
    href: "/analytics",
    label: "View Reports",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4">
        <path d="M4 20V10M10 20V4M16 20v-7M21 20H3" strokeLinecap="round" />
      </svg>
    ),
  },
];

export default async function DashboardPage() {
  // fire due scheduled campaigns (throttled; never breaks the page)
  const { maybeRunDueCampaigns } = await import("@/lib/scheduler");
  await maybeRunDueCampaigns();

  const db = await getDb();
  const s = await getSettings();

  /* ---- stats ---- */
  const stats14 = await getStats(14);
  const last7 = stats14.slice(-7);
  const prev7 = stats14.slice(-14, -7);
  const stats30 = await getStats(30);

  const sent7 = sum(last7, "sent");
  const sentPrev = sum(prev7, "sent");
  const openRate7 = sent7 ? (sum(last7, "opened") / sent7) * 100 : 0;
  const openRatePrev = sentPrev ? (sum(prev7, "opened") / sentPrev) * 100 : 0;

  const subSeries = await db.all(
    `SELECT SUBSTR(created_at, 1, 10) AS d, COUNT(*) AS n FROM contacts
     WHERE created_at >= ? GROUP BY SUBSTR(created_at, 1, 10) ORDER BY d`,
    [isoDaysAgo(14)]
  );
  const subMap = Object.fromEntries(subSeries.map((r) => [r.d, r.n]));
  const subs7 =
    (await db.get(`SELECT COUNT(*) AS n FROM contacts WHERE created_at >= ?`, [isoDaysAgo(7)]))?.n || 0;
  const subsPrev =
    (
      await db.get(`SELECT COUNT(*) AS n FROM contacts WHERE created_at >= ? AND created_at < ?`, [
        isoDaysAgo(14),
        isoDaysAgo(7),
      ])
    )?.n || 0;
  // fill gaps for a continuous sparkline
  const subSpark = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    subSpark.push(subMap[d] || 0);
  }

  /* ---- reputation (30d) ---- */
  const sent30 = sum(stats30, "sent");
  const bounced30 = sum(stats30, "bounced");
  const unsub30 = sum(stats30, "unsubscribed");
  const reputation = sent30
    ? Math.max(0, Math.min(100, Math.round(100 - (bounced30 / sent30) * 600 - (unsub30 / sent30) * 150)))
    : 100;
  const repCaption = reputation >= 90 ? "Excellent" : reputation >= 75 ? "Good" : reputation >= 60 ? "Fair" : "At risk";

  /* ---- lists / automations / schedule ---- */
  const automations = (await getAutomations()).filter((a) => a.status === "active").slice(0, 3);
  const scheduled = (await getCampaigns())
    .filter((c) => c.status === "scheduled")
    .sort((a, b) => new Date(a.scheduled_at) - new Date(b.scheduled_at))
    .slice(0, 3);

  /* ---- deliverability ---- */
  const domains = await getDomains();
  const verified = domains.filter((d) => d.status === "verified");
  const allVerified = domains.length > 0 && verified.length === domains.length;
  const score =
    domains.length === 0
      ? 0
      : Math.min(100, 60 + Math.min(28, verified.length * 14) + (allVerified ? 12 : 0));
  const primary = verified[0] || domains[0];

  return (
    <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
      {/* ---------------- left rail ---------------- */}
      <div className="space-y-5">
        {/* quick actions */}
        <section className="card card-pad">
          <div className="mb-3.5 flex items-center justify-between">
            <div>
              <h2 className="section-title">Quick actions</h2>
              <p className="section-sub">You can quick action at a time.</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {QUICK_ACTIONS.map((a) => (
              <Link
                key={a.label}
                href={a.href}
                className="group flex flex-col gap-2.5 rounded-2xl border border-line bg-[var(--color-hover)] p-3 transition hover:-translate-y-0.5 hover:border-[var(--color-line-strong)] hover:shadow-md"
              >
                <span
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-white transition group-hover:scale-105"
                  style={{
                    background:
                      "linear-gradient(135deg, var(--color-brand-from), var(--color-brand-to))",
                  }}
                >
                  {a.icon}
                </span>
                <span className="text-[12.5px] font-semibold leading-tight text-ink-soft group-hover:text-ink">
                  {a.label}
                </span>
              </Link>
            ))}
          </div>
        </section>

        {/* active automations */}
        <section className="card card-pad">
          <div className="mb-1">
            <h2 className="section-title">Active Automations</h2>
            <p className="section-sub">Automated journeys working behind the scenes.</p>
          </div>
          <ul className="mt-3 space-y-2.5">
            {automations.length === 0 && (
              <li className="rounded-xl bg-[var(--color-hover)] px-3 py-4 text-center text-xs text-muted">
                No active automations — turn one on to start nurturing.
              </li>
            )}
            {automations.map((a) => (
              <li
                key={a.id}
                className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5"
              >
                <span
                  className="flex h-8 w-8 flex-none items-center justify-center rounded-lg text-white"
                  style={{
                    background:
                      "linear-gradient(135deg, var(--color-brand-from), var(--color-brand-to))",
                  }}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4">
                    <path d="M13 2.5 5 13.5h6l-1 8 8-11h-6l1-8z" strokeLinejoin="round" />
                  </svg>
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-bold text-ink">{a.name}</p>
                  <p className="text-[11px] text-muted">
                    <span style={{ color: "var(--color-brand)", fontWeight: 700 }}>
                      ● {Math.round(a.open_rate)}%
                    </span>{" "}
                    open · {formatNumber(a.enrolled)} enrolled
                  </p>
                </div>
              </li>
            ))}
          </ul>
          <Link href="/automations" className="btn btn-secondary mt-3.5 w-full">
            Manage Automations
          </Link>
        </section>

        {/* reputation */}
        <section className="card card-pad">
          <div className="mb-1 flex items-center justify-between">
            <div>
              <h2 className="section-title">Reputation Score</h2>
              <p className="section-sub">See your sending reputation.</p>
            </div>
            <Link
              href="/analytics"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-[var(--color-hover)] hover:text-ink"
              aria-label="Open analytics"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4">
                <path d="m9 6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Link>
          </div>
          <div className="flex justify-center pt-1">
            <Gauge value={reputation} caption={repCaption} />
          </div>
          <p className="mt-1 text-center text-xs text-muted">
            Based on the last 30 days of sending
          </p>
        </section>
      </div>

      {/* ---------------- main column ---------------- */}
      <div className="space-y-5">
        {/* KPIs */}
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          <KpiCard
            title="Emails Sent"
            value={formatNumber(sent7)}
            hint="Last 7 days"
            delta={delta(sent7, sentPrev)}
            series={stats14.map((r) => r.sent)}
            seriesColor="#6366f1"
            icon={
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4.5 w-4.5">
                <rect x="3" y="5" width="18" height="14" rx="2.5" />
                <path d="m4 7 8 6 8-6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            }
          />
          <KpiCard
            title="Open Rate"
            value={`${openRate7.toFixed(1)}%`}
            hint={`${formatNumber(sum(last7, "opened"))} opens`}
            delta={delta(openRate7, openRatePrev)}
            series={stats14.map((r) => (r.sent ? (100 * r.opened) / r.sent : 0))}
            seriesColor="#e93bf5"
            icon={
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4.5 w-4.5">
                <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
                <circle cx="12" cy="12" r="2.8" />
              </svg>
            }
          />
          <KpiCard
            title="New Subscribers"
            value={`+${formatNumber(subs7)}`}
            hint="Last 7 days"
            delta={delta(subs7, subsPrev)}
            series={subSpark}
            seriesColor="var(--color-brand)"
            icon={
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4.5 w-4.5">
                <circle cx="10" cy="8.5" r="3.4" />
                <path d="M4 19.5c.8-3.2 3.2-5 6-5s5.2 1.8 6 5" strokeLinecap="round" />
                <path d="M18.5 6v5M16 8.5h5" strokeLinecap="round" />
              </svg>
            }
          />
        </div>

        {/* campaign performance */}
        <section className="card card-pad">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="section-title">Campaign Performance</h2>
              <p className="section-sub">
                Monitor how your latest sends are performing in real time.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-bold text-ink-soft">
                Last 14 days
              </span>
              <Link
                href="/analytics"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface text-ink-soft hover:bg-[var(--color-hover)]"
                aria-label="Full analytics"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4">
                  <path d="M14 4h6v6M20 4l-8 8M10 6H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </Link>
            </div>
          </div>
          <PerformanceChart data={stats14} rangeLabel="Last 14 days" />
        </section>

        {/* deliverability + schedule */}
        <div className="grid gap-5 md:grid-cols-2">
          <section className="card card-pad">
            <div className="mb-3">
              <h2 className="section-title">Deliverability Score</h2>
              <p className="section-sub">Your inbox placement is healthy.</p>
            </div>
            <div className="flex items-center gap-5">
              <div
                className="relative h-24 w-24 flex-none rounded-full"
                style={{
                  background: `conic-gradient(var(--color-brand) ${score * 3.6}deg, var(--color-hover) 0deg)`,
                }}
              >
                <div className="absolute inset-[7px] flex items-center justify-center rounded-full bg-surface">
                  <span className="text-xl font-bold tabular-nums text-ink">{score}</span>
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold uppercase tracking-wide text-muted">
                  {primary ? primary.domain : "No domain yet"}
                </p>
                <ul className="mt-2 space-y-1.5 text-[13px] font-semibold">
                  {[
                    ["SPF record", !!primary && primary.status === "verified"],
                    ["DKIM signing", !!primary && primary.status === "verified"],
                    ["DMARC policy", !!primary && !!primary.dmarc],
                  ].map(([label, ok]) => (
                    <li key={label} className="flex items-center gap-2">
                      <span
                        className={`flex h-4.5 w-4.5 items-center justify-center rounded-full text-[10px] font-bold text-white ${ok ? "bg-[var(--color-success)]" : "bg-[var(--color-warning)]"}`}
                      >
                        {ok ? "✓" : "!"}
                      </span>
                      <span className="text-ink-soft">{label}</span>
                      <span className={`ml-auto text-[11px] font-bold ${ok ? "text-[var(--color-pass-fg)]" : "text-[var(--color-warn-fg)]"}`}>
                        {ok ? "Pass" : "Pending"}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <Link href="/domains" className="btn btn-secondary mt-4 w-full">
              Manage Domains
            </Link>
          </section>

          <section className="card card-pad">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="section-title">Schedule Campaign</h2>
                <p className="section-sub">See your scheduled campaigns.</p>
              </div>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg text-muted">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4">
                  <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
                  <path d="M3.5 9.5h17M8 3v4M16 3v4" strokeLinecap="round" />
                </svg>
              </span>
            </div>

            {scheduled.length === 0 ? (
              <div className="grid-dots flex flex-col items-center justify-center rounded-xl border border-dashed border-line-strong py-7 text-center">
                <p className="text-sm font-semibold text-ink-soft">Nothing scheduled</p>
                <p className="mt-1 text-xs text-muted">Queue a campaign to send later.</p>
                <Link href="/campaigns/new" className="btn btn-primary mt-3 !py-2 text-xs">
                  Schedule campaign
                </Link>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {scheduled.map((c) => (
                  <li key={c.id}>
                    <Link
                      href={`/campaigns/${c.id}`}
                      className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5 transition hover:border-[var(--color-line-strong)] hover:bg-[var(--color-hover)]"
                    >
                      <span className="flex-none rounded-lg bg-[var(--color-hover)] px-2.5 py-1.5 text-center">
                        <span className="block text-[10px] font-bold uppercase text-muted">
                          {relativeDay(c.scheduled_at)}
                        </span>
                        <span className="block text-[11px] font-bold tabular-nums text-ink">
                          {formatDateTime(c.scheduled_at).split(", ")[1]}
                        </span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-bold text-ink">
                          {c.name}
                        </span>
                        <span className="block truncate text-[11px] text-muted">
                          {c.list_name || "No list"} · {formatDate(c.scheduled_at)}
                        </span>
                      </span>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4 flex-none text-muted">
                        <path d="m9 6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/campaigns/new" className="btn btn-primary mt-4 w-full">
              + New campaign
            </Link>
          </section>
        </div>
      </div>
    </div>
  );
}
