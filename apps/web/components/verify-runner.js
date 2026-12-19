"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "./toast";
import { formatNumber } from "@/lib/util";

const STATUS_META = {
  deliverable: { label: "Deliverable", cls: "badge-green" },
  risky: { label: "Risky", cls: "badge-amber" },
  invalid: { label: "Invalid", cls: "badge-red" },
  unknown: { label: "Unknown", cls: "badge-gray" },
  pending: { label: "Queued", cls: "badge-gray" },
};

function CheckChip({ c }) {
  const color =
    c.state === "pass" ? "text-[var(--color-pass-fg)] bg-[var(--color-pass-bg)]"
    : c.state === "fail" ? "text-[var(--color-fail-fg)] bg-[var(--color-fail-bg)]"
    : c.state === "warn" ? "text-[var(--color-warn-fg)] bg-[var(--color-warn-bg)]"
    : "text-muted bg-[var(--color-hover)]";
  return (
    <span title={c.detail || c.label} className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${color}`}>
      {c.label}
    </span>
  );
}

export default function VerifyRunner({ lists, campaigns, initialRuns }) {
  const router = useRouter();
  const [mode, setMode] = useState("paste"); // paste | list | campaign
  const [text, setText] = useState("");
  const [listId, setListId] = useState(lists[0]?.id || "");
  const [campaignId, setCampaignId] = useState(campaigns[0]?.id || "");
  const [busy, setBusy] = useState(false);
  const [activeRun, setActiveRun] = useState(null); // {runId, total}
  const [run, setRun] = useState(null);
  const [results, setResults] = useState([]);
  const [filter, setFilter] = useState("all");
  const pollRef = useRef(null);

  const loadRun = useCallback(async (runId, withResults = true) => {
    const res = await fetch(`/api/verify/run/${runId}${withResults ? "" : "?results=0"}`);
    if (!res.ok) return null;
    const data = await res.json();
    setRun(data.run);
    if (withResults) setResults(data.results || []);
    return data.run;
  }, []);

  /* poll while running */
  useEffect(() => {
    if (!activeRun) return;
    let stop = false;
    const tick = async () => {
      const r = await loadRun(activeRun.runId, true);
      if (stop || !r) return;
      if (r.status === "done" || r.status === "failed") {
        toast(
          r.status === "done"
            ? `Verified ${r.total} address${r.total === 1 ? "" : "es"} ✅`
            : "Verification failed",
          r.status === "done" ? "success" : "error"
        );
        router.refresh();
      } else {
        pollRef.current = setTimeout(tick, 1500);
      }
    };
    pollRef.current = setTimeout(tick, 900);
    return () => {
      stop = true;
      clearTimeout(pollRef.current);
    };
  }, [activeRun, loadRun, router]);

  async function start() {
    let payload = {};
    if (mode === "paste") {
      const emails = text.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
      if (!emails.length) return toast("Paste at least one email", "error");
      payload = { emails };
    } else if (mode === "list") {
      if (!listId) return toast("Pick a list", "error");
      payload = { list_id: Number(listId), source: `list: ${lists.find((l) => l.id === Number(listId))?.name}` };
    } else {
      if (!campaignId) return toast("Pick a campaign", "error");
      payload = { campaign_id: Number(campaignId) };
    }

    setBusy(true);
    try {
      const res = await fetch("/api/verify/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not start run");
      setActiveRun({ runId: data.runId, total: data.total });
      setRun(null);
      setResults([]);
      toast(`Queued ${data.total} address${data.total === 1 ? "" : "es"} (${data.mode} mode)`);
    } catch (e) {
      toast(e.message, "error");
    } finally {
      setBusy(false);
    }
  }

  function exportCsv() {
    const rows = results.filter((r) => r.status !== "pending");
    const header = "email,status,score,spam_score,spam_verdict,checks";
    const lines = rows.map((r) =>
      [
        r.email,
        r.status,
        r.score,
        r.spam_score,
        r.spam_verdict,
        (r.checks || []).map((c) => `${c.id}:${c.state}`).join(" "),
      ]
        .map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`)
        .join(",")
    );
    const blob = new Blob([[header, ...lines].join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `mailverifier-run-${activeRun?.runId || "export"}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast(`Exported ${rows.length} results`);
  }

  const filtered =
    filter === "all" ? results : results.filter((r) => r.status === filter);
  const counts = results.reduce(
    (acc, r) => ((acc[r.status] = (acc[r.status] || 0) + 1), acc),
    {}
  );
  const total = run?.total || activeRun?.total || 0;
  const processed = run?.processed || 0;
  const pctDone = total ? Math.round((processed / total) * 100) : 0;

  return (
    <div className="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
      {/* ------- input panel ------- */}
      <div className="space-y-5 lg:sticky lg:top-24 lg:self-start">
        <section className="card card-pad">
          <h2 className="section-title mb-3">Start a verification</h2>
          <div className="mb-3 flex gap-1 rounded-full border border-line bg-[var(--color-hover)] p-1">
            {[
              ["paste", "Paste"],
              ["list", "List"],
              ["campaign", "Campaign"],
            ].map(([id, label]) => (
              <button
                key={id}
                onClick={() => setMode(id)}
                className={`flex-1 rounded-full py-1.5 text-xs font-bold transition ${
                  mode === id ? "text-white" : "text-muted hover:text-ink"
                }`}
                style={
                  mode === id
                    ? { background: "linear-gradient(115deg, var(--color-brand-from), var(--color-brand-to))" }
                    : undefined
                }
              >
                {label}
              </button>
            ))}
          </div>

          {mode === "paste" && (
            <textarea
              className="textarea !min-h-[150px]"
              placeholder={"sara@acme.io\nyoussef@globex.ma, info@company.com"}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          )}
          {mode === "list" && (
            <select className="select" value={listId} onChange={(e) => setListId(e.target.value)}>
              {lists.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} ({l.contact_count})
                </option>
              ))}
            </select>
          )}
          {mode === "campaign" && (
            <select className="select" value={campaignId} onChange={(e) => setCampaignId(e.target.value)}>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}

          <button onClick={start} disabled={busy} className="btn btn-primary mt-3.5 w-full">
            {busy ? "Starting…" : "▶ Run pre-send check"}
          </button>
          <p className="mt-3 text-[11px] leading-relaxed text-muted">
            Pipeline: syntax → role/disposable → MX →{" "}
            {process.env.REACHER_URL ? "Reacher API" : "SMTP RCPT probe"} → spam
            score. Nothing is ever emailed during verification.
          </p>
        </section>

        {run && (
          <section className="card card-pad">
            <div className="flex items-center justify-between">
              <h2 className="section-title">Run #{run.id}</h2>
              <span className={`badge ${run.status === "done" ? "badge-green" : run.status === "failed" ? "badge-red" : "badge-amber"}`}>
                {run.status}
              </span>
            </div>
            <p className="section-sub">{run.source} · engine {run.engine}</p>

            <div className="mt-3 progress-track">
              <div className="progress-fill" style={{ width: `${pctDone}%` }} />
            </div>
            <p className="mt-1.5 text-xs font-semibold text-muted">
              {formatNumber(processed)} / {formatNumber(total)} verified ({pctDone}%)
            </p>

            <div className="mt-3.5 grid grid-cols-2 gap-2 text-center">
              {["deliverable", "risky", "invalid", "unknown"].map((k) => (
                <div key={k} className="rounded-xl bg-[var(--color-hover)] px-2 py-2">
                  <p className="text-lg font-bold tabular-nums text-ink">
                    {counts[k] || (run.status === "done" ? run[k] : 0)}
                  </p>
                  <p className="text-[10px] font-bold uppercase tracking-wide text-muted">
                    {STATUS_META[k].label}
                  </p>
                </div>
              ))}
            </div>

            {run.status === "done" && (
              <button onClick={exportCsv} className="btn btn-secondary mt-3.5 w-full">
                ⬇ Export results CSV
              </button>
            )}
          </section>
        )}
      </div>

      {/* ------- results ------- */}
      <section className="min-w-0 space-y-4">
        {!activeRun && (
          <div className="grid-dots card flex flex-col items-center justify-center py-16 text-center">
            <p className="text-sm font-bold text-ink">No verification running</p>
            <p className="mt-1 max-w-sm text-xs text-muted">
              Paste addresses, pick a list or a campaign — MailVerifier scores
              every address 0–100 before you spend a single send.
            </p>
          </div>
        )}

        {activeRun && (
          <div className="card overflow-hidden">
            <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
              {["all", "deliverable", "risky", "invalid", "unknown", "pending"].map((f) => {
                const n = f === "all" ? results.length : counts[f] || 0;
                if (f !== "all" && !n && run?.status === "done") return null;
                return (
                  <button
                    key={f}
                    onClick={() => setFilter(f)}
                    className={`rounded-full px-3 py-1.5 text-xs font-bold capitalize transition ${
                      filter === f ? "text-white" : "border border-line bg-surface text-ink-soft hover:border-[var(--color-line-strong)]"
                    }`}
                    style={
                      filter === f
                        ? { background: "linear-gradient(115deg, var(--color-brand-from), var(--color-brand-to))" }
                        : undefined
                    }
                  >
                    {f} · {n}
                  </button>
                );
              })}
            </div>

            <div className="max-h-[640px] overflow-auto">
              <table className="data-table min-w-[760px]">
                <thead className="sticky top-0 z-10">
                  <tr>
                    <th>Email</th>
                    <th>Status</th>
                    <th>Score</th>
                    <th>Checks</th>
                    <th>Spam</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => {
                    const meta = STATUS_META[r.status] || STATUS_META.unknown;
                    return (
                      <tr key={r.id}>
                        <td className="font-bold text-ink">{r.email}</td>
                        <td>
                          <span className={`badge ${meta.cls}`}>{meta.label}</span>
                        </td>
                        <td>
                          <div className="flex items-center gap-2">
                            <div className="progress-track w-14">
                              <div
                                className="progress-fill"
                                style={{
                                  width: `${Math.max(3, r.score)}%`,
                                  background:
                                    r.score >= 80
                                      ? "var(--color-success)"
                                      : r.score >= 50
                                        ? "var(--color-warning)"
                                        : "var(--color-danger)",
                                }}
                              />
                            </div>
                            <span className="text-xs font-bold tabular-nums">{r.score}</span>
                          </div>
                        </td>
                        <td>
                          <div className="flex flex-wrap gap-1">
                            {(r.checks || []).map((c) => (
                              <CheckChip key={c.id} c={c} />
                            ))}
                          </div>
                        </td>
                        <td className="whitespace-nowrap text-xs font-semibold">
                          {r.spam_verdict && r.spam_verdict !== "n/a" ? (
                            <span
                              className={
                                r.spam_verdict === "spam"
                                  ? "text-[var(--color-fail-fg)]"
                                  : r.spam_verdict === "suspicious"
                                    ? "text-[var(--color-warn-fg)]"
                                    : "text-[var(--color-pass-fg)]"
                              }
                            >
                              {r.spam_score} · {r.spam_verdict}
                            </span>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-sm text-muted">
                        {run?.status === "pending" || run?.status === "queued"
                          ? "Waiting for the worker…"
                          : "Nothing in this filter"}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
