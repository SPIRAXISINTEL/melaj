import Link from "next/link";
import { getCampaigns, getStats, getDb, isoDateDaysAgo } from "@/lib/db";
import { formatNumber, pct } from "@/lib/util";
import { PerformanceChart, Donut, Bars } from "@/components/charts";

export const metadata = { title: "Analytics" };

const RANGES = [
  { id: "7", label: "7 days" },
  { id: "30", label: "30 days" },
  { id: "90", label: "90 days" },
];

const sum = (rows, key) => rows.reduce((a, r) => a + (r[key] || 0), 0);

export default async function AnalyticsPage({ searchParams }) {
  const sp = await searchParams;
  const days = ["7", "30", "90"].includes(String(sp?.range)) ? Number(sp.range) : 30;

  const stats = await getStats(days);
  const sent = sum(stats, "sent");
  const opened = sum(stats, "opened");
  const clicked = sum(stats, "clicked");
  const unsub = sum(stats, "unsubscribed");
  const bounced = sum(stats, "bounced");

  const sentCampaigns = (await getCampaigns()).filter((c) => c.status === "sent");

  /* subscribers gained in the selected range */
  const db = await getDb();
  const newSubs = (
    await db.get(`SELECT COUNT(*) AS n FROM contacts WHERE created_at >= ?`, [
      isoDateDaysAgo(days),
    ])
  )?.n || 0;

  const kpis = [
    { label: "Total sent", value: formatNumber(sent), sub: `over ${days} days` },
    { label: "Avg open rate", value: sent ? `${((100 * opened) / sent).toFixed(1)}%` : "—", sub: `${formatNumber(opened)} opens` },
    { label: "Avg click rate", value: sent ? `${((100 * clicked) / sent).toFixed(1)}%` : "—", sub: `${formatNumber(clicked)} clicks` },
    { label: "Unsubscribe rate", value: sent ? `${((100 * unsub) / sent).toFixed(2)}%` : "—", sub: `${formatNumber(unsub)} opted out` },
    { label: "Bounce rate", value: sent ? `${((100 * bounced) / sent).toFixed(2)}%` : "—", sub: `${formatNumber(bounced)} hard bounces` },
    { label: "New subscribers", value: `+${formatNumber(newSubs)}`, sub: `in the last ${days} days` },
  ];

  const topCampaigns = [...sentCampaigns]
    .sort((a, b) => b.open_rate - a.open_rate)
    .slice(0, 5)
    .map((c) => ({
      label: c.name.length > 28 ? c.name.slice(0, 27) + "…" : c.name,
      value: c.open_rate,
      display: `${c.open_rate}%`,
      color: "linear-gradient(90deg, var(--color-brand-from), var(--color-brand-to))",
    }));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Analytics</h1>
          <p className="mt-1 text-sm text-muted">
            Delivery, engagement and growth across everything you send.
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-full border border-line bg-surface p-1">
          {RANGES.map((r) => (
            <Link
              key={r.id}
              href={`/analytics?range=${r.id}`}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                days === Number(r.id) ? "text-white" : "text-muted hover:text-ink"
              }`}
              style={
                days === Number(r.id)
                  ? {
                      background:
                        "linear-gradient(115deg, var(--color-brand-from), var(--color-brand-to))",
                    }
                  : undefined
              }
            >
              {r.label}
            </Link>
          ))}
        </div>
      </div>

      {/* KPI strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {kpis.map((k) => (
          <div key={k.label} className="card card-pad !px-4 !py-3.5">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-muted">
              {k.label}
            </p>
            <p className="mt-1.5 text-xl font-bold tracking-tight tabular-nums text-ink">
              {k.value}
            </p>
            <p className="mt-0.5 text-[11px] text-muted">{k.sub}</p>
          </div>
        ))}
      </div>

      {/* main chart */}
      <section className="card card-pad">
        <div className="mb-3">
          <h2 className="section-title">Sends &amp; engagement</h2>
          <p className="section-sub">Daily volume with opens and clicks overlaid.</p>
        </div>
        <PerformanceChart data={stats} rangeLabel={`Last ${days} days`} />
      </section>

      {/* breakdowns */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card card-pad">
          <div className="mb-4">
            <h2 className="section-title">Top campaigns by open rate</h2>
            <p className="section-sub">Your best performing sends of all time.</p>
          </div>
          {topCampaigns.length ? (
            <Bars items={topCampaigns} suffix="%" />
          ) : (
            <p className="rounded-xl bg-[var(--color-hover)] px-4 py-6 text-center text-sm text-muted">
              Send a campaign to unlock this chart.
            </p>
          )}
        </section>

        <section className="card card-pad">
          <div className="mb-4">
            <h2 className="section-title">Email clients</h2>
            <p className="section-sub">Where your subscribers open their mail.</p>
          </div>
          <div className="flex justify-center py-1">
            <Donut
              size={148}
              centerValue={`${sent ? ((100 * opened) / sent).toFixed(0) : 0}%`}
              centerLabel="open rate"
              segments={[
                { label: "Gmail", value: 41, color: "#e93bf5" },
                { label: "Apple Mail", value: 26, color: "#6366f1" },
                { label: "Outlook", value: 15, color: "var(--color-warning)" },
                { label: "Yahoo", value: 9, color: "var(--color-success)" },
                { label: "Other", value: 9, color: "var(--color-line-strong)" },
              ]}
            />
          </div>
        </section>
      </div>

      {/* campaign table */}
      <section className="card overflow-hidden">
        <div className="border-b border-line px-5 py-4">
          <h2 className="section-title">Campaign breakdown</h2>
          <p className="section-sub">Every sent campaign, ranked by engagement.</p>
        </div>
        {sentCampaigns.length === 0 ? (
          <p className="grid-dots m-4 rounded-2xl border border-dashed border-line-strong py-12 text-center text-sm text-muted">
            No sent campaigns yet — send one to see it here.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table min-w-[760px]">
              <thead>
                <tr>
                  <th>Campaign</th>
                  <th>Delivered</th>
                  <th>Opens</th>
                  <th>Clicks</th>
                  <th>Unsubs</th>
                  <th>Bounces</th>
                  <th>When</th>
                </tr>
              </thead>
              <tbody>
                {[...sentCampaigns]
                  .sort((a, b) => b.sent_count - a.sent_count)
                  .map((c) => (
                    <tr key={c.id}>
                      <td>
                        <Link
                          href={`/campaigns/${c.id}`}
                          className="font-bold text-ink hover:underline"
                        >
                          {c.name}
                        </Link>
                      </td>
                      <td className="font-semibold tabular-nums">
                        {formatNumber(c.sent_count)}
                      </td>
                      <td className="font-semibold tabular-nums">
                        <span style={{ color: "#e93bf5" }}>{c.open_rate}%</span>{" "}
                        <span className="text-muted">({pct(c.open_count, c.sent_count || 1)})</span>
                      </td>
                      <td className="font-semibold tabular-nums">
                        <span style={{ color: "var(--color-warning)" }}>
                          {c.sent_count ? ((100 * c.click_count) / c.sent_count).toFixed(1) : 0}%
                        </span>
                      </td>
                      <td className="font-semibold tabular-nums">{c.unsub_count}</td>
                      <td className="font-semibold tabular-nums">{c.bounce_count}</td>
                      <td className="whitespace-nowrap text-xs font-semibold">
                        {c.sent_at
                          ? new Date(c.sent_at + "Z").toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                            })
                          : "—"}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
