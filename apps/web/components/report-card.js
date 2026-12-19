/* HappyDeliver-style report view: A–F grade + weighted factor bars +
   headers / MIME / links breakdown. Used by Inbox Lab and Reports. */

export default function ReportCard({ report, compact = false }) {
  const factors = Array.isArray(report.factors)
    ? report.factors
    : Object.values(report.factors || {});
  const links = Array.isArray(report.links) ? report.links : [];
  const headers = report.headers || {};
  const gradeColor =
    report.grade === "A" || report.grade === "B"
      ? "var(--color-success)"
      : report.grade === "C"
        ? "var(--color-warning)"
        : "var(--color-danger)";

  return (
    <div className="space-y-5">
      {/* headline */}
      <div className="flex flex-wrap items-center gap-5">
        <div
          className="flex h-20 w-20 flex-none flex-col items-center justify-center rounded-2xl text-white shadow-lg"
          style={{ background: `linear-gradient(135deg, ${gradeColor}, ${gradeColor}bb)` }}
        >
          <span className="text-3xl font-black leading-none">{report.grade}</span>
          <span className="text-[10px] font-bold uppercase tracking-wider opacity-85">grade</span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-2xl font-bold tracking-tight tabular-nums">
            {report.score}
            <span className="text-base font-semibold text-muted">/100</span>
          </p>
          <p className="mt-1 text-sm leading-relaxed text-ink-soft">{report.summary}</p>
        </div>
        <div className="rounded-xl bg-[var(--color-hover)] px-4 py-3 text-center">
          <p className="text-lg font-bold tabular-nums" style={{ color: gradeColor }}>
            {report.spam_score}
          </p>
          <p className="text-[10px] font-bold uppercase tracking-wide text-muted">
            {report.spam_engine} score
          </p>
        </div>
      </div>

      {/* weighted factors */}
      <div className="space-y-3">
        {factors.map((f) => (
          <div key={f.id || f.label}>
            <div className="mb-1 flex items-baseline gap-2 text-xs">
              <span className="font-bold text-ink">{f.label}</span>
              <span className="rounded-md bg-[var(--color-hover)] px-1.5 py-0.5 text-[10px] font-bold text-muted">
                weight {f.weight}
              </span>
              <span className="ml-auto font-bold tabular-nums text-ink">{f.value}/100</span>
            </div>
            <div className="progress-track">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.max(2, f.value)}%`,
                  background:
                    f.value >= 80
                      ? "var(--color-success)"
                      : f.value >= 55
                        ? "linear-gradient(90deg, var(--color-brand-from), var(--color-brand-to))"
                        : "var(--color-danger)",
                }}
              />
            </div>
            {f.detail && <p className="mt-1 text-[11px] text-muted">{f.detail}</p>}
          </div>
        ))}
      </div>

      {!compact && (
        <>
          {/* headers */}
          <div className="rounded-xl border border-line p-4">
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">
              Message headers
            </h4>
            <dl className="grid gap-x-6 gap-y-1.5 text-xs sm:grid-cols-2">
              {[
                ["From", headers.from],
                ["To", headers.to],
                ["Subject", headers.subject],
                ["Date", headers.date],
                ["Message-ID", headers.messageId],
                ["Return-Path", headers.returnPath],
                ["Received hops", headers.receivedCount],
                ["List-Unsubscribe", headers.listUnsubscribe ? "yes" : "no"],
              ].map(([k, v]) => (
                <div key={k} className="flex gap-2">
                  <dt className="w-28 flex-none font-semibold text-muted">{k}</dt>
                  <dd className="min-w-0 truncate font-semibold text-ink-soft" title={String(v ?? "")}>
                    {v ? String(v) : "—"}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {/* links */}
          <div className="rounded-xl border border-line p-4">
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">
              Links ({links.length})
            </h4>
            {links.length === 0 ? (
              <p className="text-xs text-muted">No external links found.</p>
            ) : (
              <ul className="space-y-1.5">
                {links.slice(0, 12).map((l) => (
                  <li key={l.url} className="flex items-center gap-2 text-xs">
                    <span
                      className={`badge badge-plain ${
                        l.kind === "shortener"
                          ? "badge-red"
                          : l.kind === "insecure"
                            ? "badge-amber"
                            : l.kind === "unsubscribe"
                              ? "badge-green"
                              : "badge-gray"
                      }`}
                    >
                      {l.kind}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-mono text-ink-soft">{l.url}</span>
                  </li>
                ))}
                {links.length > 12 && (
                  <li className="text-[11px] text-muted">+ {links.length - 12} more…</li>
                )}
              </ul>
            )}
          </div>

          {/* mime + attachments */}
          {(report.mime?.tree?.length > 0 || report.attachments?.length > 0) && (
            <div className="rounded-xl border border-line p-4">
              <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">
                MIME structure
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {(report.mime?.tree || []).slice(0, 14).map((n, i) => (
                  <span key={i} className="rounded-md bg-[var(--color-hover)] px-2 py-1 font-mono text-[10px] font-semibold text-ink-soft">
                    {n.contentType}
                    {n.children?.length ? ` (${n.children.length})` : ""}
                  </span>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
