"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "./toast";
import { formatNumber } from "@/lib/util";

/* Campaign gate: run MailVerifier on the audience before sending and show
   a clear go / no-go verdict. */
export default function PreSendCheck({ campaignId }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [run, setRun] = useState(null);
  const [results, setResults] = useState([]);
  const pollRef = useRef(null);

  async function start() {
    setBusy(true);
    setRun(null);
    setResults([]);
    try {
      const res = await fetch("/api/verify/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaign_id: campaignId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not start check");
      setOpen(true);
      poll(data.runId);
      toast(`Checking the audience (${data.total} addresses)…`);
    } catch (e) {
      toast(e.message, "error");
    } finally {
      setBusy(false);
    }
  }

  function poll(runId) {
    pollRef.current = setTimeout(async () => {
      const res = await fetch(`/api/verify/run/${runId}`);
      if (!res.ok) return;
      const data = await res.json();
      setRun(data.run);
      setResults(data.results || []);
      if (data.run.status === "running" || data.run.status === "queued") poll(runId);
      else toast(`Check complete — ${data.run.deliverable} deliverable`, "success");
    }, 1200);
  }

  useEffect(() => () => clearTimeout(pollRef.current), []);

  const total = run?.total || 0;
  const deliverablePct = total ? Math.round((100 * run.deliverable) / total) : 0;
  const badPct = total ? Math.round((100 * (run.invalid + run.unknown)) / total) : 0;
  const verdict =
    !run || run.status !== "done"
      ? null
      : badPct <= 5 && deliverablePct >= 70
        ? { label: "Ready to send ✅", color: "var(--color-success)", note: "Audience health looks great." }
        : badPct <= 20
          ? { label: "Send with caution ⚠️", color: "var(--color-warning)", note: "Consider removing invalid addresses first." }
          : { label: "Not recommended 🛑", color: "var(--color-danger)", note: "Too many invalid/unknown addresses — your reputation is at risk." };

  return (
    <>
      <button onClick={start} disabled={busy} className="btn btn-secondary">
        {busy ? "Starting…" : "🛡 Pre-send check"}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[var(--color-overlay)] p-4 backdrop-blur-[2px]"
          onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}
        >
          <div className="fade-up my-10 w-full max-w-lg rounded-2xl border border-line bg-surface shadow-2xl">
            <div className="flex items-start justify-between border-b border-line px-5 py-4">
              <div>
                <h3 className="text-base font-bold tracking-tight">Pre-send gate</h3>
                <p className="text-xs text-muted">
                  MailVerifier · {formatNumber(total)} addresses · engine {run?.engine || "…"}
                </p>
              </div>
              <button
                onClick={() => setOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-[var(--color-hover)]"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            <div className="px-5 py-5">
              {!run || run.status !== "done" ? (
                <div className="py-6 text-center">
                  <div
                    className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-[3px] border-line border-t-transparent"
                    style={{ borderTopColor: "var(--color-brand)" }}
                  />
                  <p className="text-sm font-semibold text-ink-soft">
                    Verifying {formatNumber(run?.processed || 0)} / {formatNumber(run?.total || 0)}…
                  </p>
                  <div className="progress-track mx-auto mt-3 max-w-xs">
                    <div
                      className="progress-fill"
                      style={{
                        width: `${run?.total ? Math.round((100 * run.processed) / run.total) : 0}%`,
                      }}
                    />
                  </div>
                </div>
              ) : (
                <>
                  <div
                    className="rounded-xl px-4 py-3.5 text-center"
                    style={{ background: `${verdict.color}14` }}
                  >
                    <p className="text-lg font-bold" style={{ color: verdict.color }}>
                      {verdict.label}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-soft">{verdict.note}</p>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {[
                      ["Deliverable", run.deliverable, "var(--color-success)"],
                      ["Risky", run.risky, "var(--color-warning)"],
                      ["Invalid", run.invalid, "var(--color-danger)"],
                      ["Unknown", run.unknown, "var(--color-muted)"],
                    ].map(([label, value, color]) => (
                      <div key={label} className="rounded-xl bg-[var(--color-hover)] px-2 py-2.5 text-center">
                        <p className="text-lg font-bold tabular-nums" style={{ color }}>
                          {value}
                        </p>
                        <p className="text-[10px] font-bold uppercase tracking-wide text-muted">
                          {label}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 rounded-xl border border-line p-3.5">
                    <p className="text-xs font-bold uppercase tracking-wider text-muted">
                      Content spam score
                    </p>
                    <p className="mt-1 text-sm font-semibold text-ink-soft">
                      {run.avg_spam > 0 ? (
                        <>
                          <span
                            style={{
                              color:
                                run.avg_spam >= 5
                                  ? "var(--color-danger)"
                                  : run.avg_spam >= 3
                                    ? "var(--color-warning)"
                                    : "var(--color-success)",
                            }}
                          >
                            {run.avg_spam}/5.0
                          </span>{" "}
                          — {run.avg_spam >= 5 ? "spammy, rewrite before sending" : run.avg_spam >= 3 ? "suspicious phrasing detected" : "content is clean"}
                        </>
                      ) : (
                        "No campaign content attached to this run"
                      )}
                    </p>
                  </div>

                  <div className="mt-4 max-h-40 overflow-y-auto rounded-xl border border-line">
                    <table className="data-table">
                      <tbody>
                        {results.slice(0, 50).map((r) => (
                          <tr key={r.id}>
                            <td className="py-2 text-xs font-semibold">{r.email}</td>
                            <td className="py-2 text-right">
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
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="mt-2 text-center text-[11px] text-muted">
                    Showing first {Math.min(50, results.length)} — full results in{" "}
                    <a href="/verify" className="font-bold" style={{ color: "var(--color-brand)" }}>
                      MailVerifier
                    </a>
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
