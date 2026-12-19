"use client";

import { useState } from "react";
import { toast } from "./toast";
import ReportCard from "./report-card";
import { formatDateTime, formatNumber } from "@/lib/util";

const RUN_STATUS = {
  queued: { label: "Queued", cls: "badge-gray" },
  running: { label: "Running", cls: "badge-amber" },
  done: { label: "Done", cls: "badge-green" },
  failed: { label: "Failed", cls: "badge-red" },
};

export default function ReportsClient({ runs, reports }) {
  const [openRun, setOpenRun] = useState(null); // {run, results}
  const [openReport, setOpenReport] = useState(null);
  const [busy, setBusy] = useState(false);

  async function loadRun(id) {
    setBusy(true);
    try {
      const res = await fetch(`/api/verify/run/${id}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Load failed");
      setOpenRun(data);
    } catch (e) {
      toast(e.message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function loadReport(id) {
    setBusy(true);
    try {
      const res = await fetch(`/api/reports/${id}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Load failed");
      setOpenReport(data.report);
    } catch (e) {
      toast(e.message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Reports</h1>
        <p className="mt-1 text-sm text-muted">
          Verification history (MailVerifier) and deliverability reports
          (HappyDeliver-style A–F grading).
        </p>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        {/* ---------- verification runs ---------- */}
        <section className="card overflow-hidden">
          <div className="border-b border-line px-5 py-4">
            <h2 className="section-title">Verification runs</h2>
            <p className="section-sub">Pre-send checks of lists, campaigns & pastes</p>
          </div>
          {runs.length === 0 ? (
            <p className="grid-dots m-4 rounded-2xl border border-dashed border-line-strong py-12 text-center text-sm text-muted">
              No runs yet — start one in MailVerifier.
            </p>
          ) : (
            <ul className="max-h-[520px] divide-y divide-[var(--color-line)] overflow-y-auto">
              {runs.map((r) => {
                const st = RUN_STATUS[r.status] || RUN_STATUS.queued;
                const deliverablePct = r.total ? Math.round((100 * r.deliverable) / r.total) : 0;
                return (
                  <li key={r.id}>
                    <button
                      onClick={() => loadRun(r.id)}
                      disabled={busy}
                      className="flex w-full items-center gap-4 px-5 py-3.5 text-left transition hover:bg-[var(--color-hover)]"
                    >
                      <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-[var(--color-hover)] text-xs font-black text-ink-soft">
                        #{r.id}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold text-ink">{r.source}</span>
                        <span className="block text-xs text-muted">
                          {formatDateTime(r.created_at)} · {r.kind} · engine {r.engine}
                        </span>
                      </span>
                      <span className="hidden text-right sm:block">
                        <span className="block text-sm font-bold tabular-nums text-ink">
                          {deliverablePct}%
                        </span>
                        <span className="block text-[10px] font-semibold uppercase text-muted">
                          deliverable
                        </span>
                      </span>
                      <span className={`badge ${st.cls}`}>{st.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* ---------- deliverability reports ---------- */}
        <section className="card overflow-hidden">
          <div className="border-b border-line px-5 py-4">
            <h2 className="section-title">Deliverability reports</h2>
            <p className="section-sub">Graded analysis of received .EML messages</p>
          </div>
          {reports.length === 0 ? (
            <p className="grid-dots m-4 rounded-2xl border border-dashed border-line-strong py-12 text-center text-sm text-muted">
              No reports yet — attach an .EML in the Inbox Lab.
            </p>
          ) : (
            <ul className="max-h-[520px] divide-y divide-[var(--color-line)] overflow-y-auto">
              {reports.map((r) => (
                <li key={r.id}>
                  <button
                    onClick={() => loadReport(r.id)}
                    disabled={busy}
                    className="flex w-full items-center gap-4 px-5 py-3.5 text-left transition hover:bg-[var(--color-hover)]"
                  >
                    <span
                      className="flex h-10 w-10 flex-none items-center justify-center rounded-xl text-lg font-black text-white"
                      style={{
                        background:
                          r.grade === "A" || r.grade === "B"
                            ? "var(--color-success)"
                            : r.grade === "C"
                              ? "var(--color-warning)"
                              : "var(--color-danger)",
                      }}
                    >
                      {r.grade}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold text-ink">
                        {r.name || r.subject || `Report #${r.id}`}
                      </span>
                      <span className="block text-xs text-muted">
                        {formatDateTime(r.created_at)}
                        {r.seed_email ? ` · ${r.seed_email}` : ""}
                        {r.placement ? ` · ${r.placement}` : ""}
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="block text-sm font-bold tabular-nums text-ink">
                        {Math.round(r.score)}/100
                      </span>
                      <span className="block text-[10px] font-semibold text-muted">
                        {r.spam_engine} {r.spam_score}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* ---------- run detail ---------- */}
      {openRun && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[var(--color-overlay)] p-4 backdrop-blur-[2px]"
          onMouseDown={(e) => e.target === e.currentTarget && setOpenRun(null)}
        >
          <div className="fade-up my-8 w-full max-w-4xl rounded-2xl border border-line bg-surface shadow-2xl">
            <div className="flex items-start justify-between border-b border-line px-5 py-4">
              <div>
                <h3 className="text-base font-bold tracking-tight">
                  Verification run #{openRun.run.id} — {openRun.run.source}
                </h3>
                <p className="text-xs text-muted">
                  {formatDateTime(openRun.run.created_at)} · {openRun.run.status} ·{" "}
                  {formatNumber(openRun.run.processed)}/{formatNumber(openRun.run.total)} processed
                </p>
              </div>
              <button
                onClick={() => setOpenRun(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-[var(--color-hover)]"
                aria-label="Close"
              >
                ✕
              </button>
            </div>
            <div className="max-h-[70vh] overflow-y-auto px-5 py-4">
              <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  ["Deliverable", openRun.run.deliverable, "var(--color-success)"],
                  ["Risky", openRun.run.risky, "var(--color-warning)"],
                  ["Invalid", openRun.run.invalid, "var(--color-danger)"],
                  ["Unknown", openRun.run.unknown, "var(--color-muted)"],
                ].map(([label, value, color]) => (
                  <div key={label} className="rounded-xl bg-[var(--color-hover)] px-3 py-2.5 text-center">
                    <p className="text-xl font-bold tabular-nums" style={{ color }}>
                      {value}
                    </p>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-muted">{label}</p>
                  </div>
                ))}
              </div>
              <div className="overflow-x-auto rounded-xl border border-line">
                <table className="data-table min-w-[560px]">
                  <thead>
                    <tr>
                      <th>Email</th>
                      <th>Status</th>
                      <th>Score</th>
                      <th>Spam</th>
                    </tr>
                  </thead>
                  <tbody>
                    {openRun.results.slice(0, 300).map((r) => (
                      <tr key={r.id}>
                        <td className="font-semibold text-ink">{r.email}</td>
                        <td>
                          <span
                            className={`badge ${
                              r.status === "deliverable"
                                ? "badge-green"
                                : r.status === "risky"
                                  ? "badge-amber"
                                  : r.status === "invalid"
                                    ? "badge-red"
                                    : "badge-gray"
                            }`}
                          >
                            {r.status}
                          </span>
                        </td>
                        <td className="font-bold tabular-nums">{r.score}</td>
                        <td className="text-xs font-semibold">
                          {r.spam_verdict && r.spam_verdict !== "n/a"
                            ? `${r.spam_score} · ${r.spam_verdict}`
                            : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {openRun.results.length > 300 && (
                <p className="mt-2 text-center text-xs text-muted">
                  Showing first 300 of {openRun.results.length} — export from MailVerifier for the full list
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ---------- report detail ---------- */}
      {openReport && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[var(--color-overlay)] p-4 backdrop-blur-[2px]"
          onMouseDown={(e) => e.target === e.currentTarget && setOpenReport(null)}
        >
          <div className="fade-up my-8 w-full max-w-3xl rounded-2xl border border-line bg-surface shadow-2xl">
            <div className="flex items-start justify-between border-b border-line px-5 py-4">
              <div>
                <h3 className="text-base font-bold tracking-tight">{openReport.name}</h3>
                <p className="text-xs text-muted">
                  {formatDateTime(openReport.created_at)} · deliverability report
                </p>
              </div>
              <button
                onClick={() => setOpenReport(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-[var(--color-hover)]"
                aria-label="Close"
              >
                ✕
              </button>
            </div>
            <div className="px-5 py-4">
              <ReportCard report={openReport} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
