"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "./toast";
import ReportCard from "./report-card";

const PROVIDERS = [
  { id: "gmail", label: "Gmail", color: "#ea4335" },
  { id: "outlook", label: "Outlook", color: "#0078d4" },
  { id: "yahoo", label: "Yahoo", color: "#6001d2" },
  { id: "aol", label: "AOL", color: "#003b9a" },
  { id: "custom", label: "Custom", color: "var(--color-muted)" },
];

const PLACEMENT = {
  inbox: { label: "Inbox", cls: "badge-green" },
  promo: { label: "Promotions", cls: "badge-amber" },
  spam: { label: "Spam", cls: "badge-red" },
  junk: { label: "Junk", cls: "badge-red" },
  unknown: { label: "Unknown", cls: "badge-gray" },
  "": { label: "—", cls: "badge-gray" },
};

const TEST_STATUS = {
  queued: { label: "Queued", cls: "badge-amber" },
  sent: { label: "Sent", cls: "badge-green" },
  simulated: { label: "Simulated", cls: "badge-gray" },
  analyzing: { label: "Analyzing…", cls: "badge-amber" },
  analyzed: { label: "Analyzed", cls: "badge-green" },
  failed: { label: "Failed", cls: "badge-red" },
  draft: { label: "Draft", cls: "badge-gray" },
};

export default function InboxLabClient({ seeds, tests, smtpLive }) {
  const router = useRouter();
  const [tab, setTab] = useState("tests"); // tests | seeds | newTest
  const [busy, setBusy] = useState(false);
  const [seedForm, setSeedForm] = useState({ provider: "gmail", email: "", note: "" });
  const [testForm, setTestForm] = useState({
    seed_id: seeds.find((s) => s.active)?.id || seeds[0]?.id || "",
    subject: "Melaj inbox placement test",
    from_domain: "",
  });
  const [report, setReport] = useState(null); // loaded report JSON
  const [reportOpen, setReportOpen] = useState(false);
  const fileRef = useRef(null);
  const uploadForRef = useRef(null);

  async function json(url, opts) {
    const res = await fetch(url, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Request failed");
    return data;
  }

  async function addSeed(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await json("/api/inbox/seeds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(seedForm),
      });
      toast("Seed account added", "success");
      setSeedForm({ provider: "gmail", email: "", note: "" });
      router.refresh();
    } catch (e2) {
      toast(e2.message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function removeSeed(s) {
    if (!confirm(`Remove seed ${s.email}?`)) return;
    try {
      await json("/api/inbox/seeds", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: s.id }),
      });
      toast("Seed removed");
      router.refresh();
    } catch (e2) {
      toast(e2.message, "error");
    }
  }

  async function sendTest(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const data = await json("/api/inbox/tests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(testForm),
      });
      toast(
        data.mode === "simulated"
          ? "Test sent (simulation mode — configure SMTP_HOST for real delivery)"
          : "Test sent to your seed inbox 📬",
        "success"
      );
      setTab("tests");
      router.refresh();
    } catch (e2) {
      toast(e2.message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function onEml(file) {
    if (!file || !uploadForRef.current) return;
    const testId = uploadForRef.current;
    try {
      const fd = new FormData();
      fd.append("file", file);
      const data = await json(`/api/inbox/tests/${testId}/eml`, { method: "POST", body: fd });
      toast(`EML uploaded — analyzing (${data.mode})…`, "success");
      router.refresh();
      // poll for the finished report
      const poll = setInterval(async () => {
        const list = await json("/api/inbox/tests");
        const t = list.tests.find((x) => x.id === testId);
        if (t && t.report_id) {
          clearInterval(poll);
          toast(`Analysis complete — grade ${t.grade}`, "success");
          router.refresh();
          openReport(t.report_id);
        } else if (t && t.status === "failed") {
          clearInterval(poll);
          toast("Analysis failed", "error");
        }
      }, 1500);
      setTimeout(() => clearInterval(poll), 60000);
    } catch (e2) {
      toast(e2.message, "error");
    } finally {
      fileRef.current && (fileRef.current.value = "");
    }
  }

  async function openReport(id) {
    try {
      const data = await json(`/api/reports/${id}`);
      setReport(data.report);
      setReportOpen(true);
    } catch (e2) {
      toast(e2.message, "error");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Inbox Lab</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Real seed inboxes (Gmail · Outlook · Yahoo · AOL) + .EML analysis.
            SpamAssassin/Rspamd detect spam signals — only a real inbox shows
            where Gmail or Microsoft actually file your mail.
          </p>
        </div>
        <span className={`badge ${smtpLive ? "badge-green" : "badge-amber"} badge-plain`}>
          {smtpLive ? "● Live SMTP" : "○ Simulation mode"}
        </span>
      </div>

      {/* tabs */}
      <div className="flex gap-1 rounded-full border border-line bg-surface p-1 w-fit">
        {[
          ["tests", "Tests"],
          ["seeds", `Seed accounts (${seeds.length})`],
          ["newTest", "+ Send test"],
        ].map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`rounded-full px-4 py-2 text-xs font-bold transition ${
              tab === id ? "text-white" : "text-muted hover:text-ink"
            }`}
            style={
              tab === id
                ? { background: "linear-gradient(115deg, var(--color-brand-from), var(--color-brand-to))" }
                : undefined
            }
          >
            {label}
          </button>
        ))}
      </div>

      {/* ---------- tests list ---------- */}
      {tab === "tests" && (
        <div className="card overflow-hidden">
          {tests.length === 0 ? (
            <div className="grid-dots m-4 rounded-2xl border border-dashed border-line-strong py-14 text-center">
              <p className="text-sm font-bold text-ink">No inbox tests yet</p>
              <p className="mt-1 text-xs text-muted">
                Send a test to your seed inbox, then attach the .EML you received.
              </p>
              <button onClick={() => setTab("newTest")} className="btn btn-primary mt-4 !py-2.5 text-xs">
                Send your first test
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="data-table min-w-[860px]">
                <thead>
                  <tr>
                    <th>Test</th>
                    <th>Seed</th>
                    <th>Provider</th>
                    <th>Status</th>
                    <th>Placement</th>
                    <th>Grade</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {tests.map((t) => {
                    const st = TEST_STATUS[t.status] || TEST_STATUS.draft;
                    const pl = PLACEMENT[t.placement] || PLACEMENT.unknown;
                    return (
                      <tr key={t.id}>
                        <td>
                          <span className="font-bold text-ink">{t.subject || `Test #${t.id}`}</span>
                          <span className="block text-xs text-muted">
                            {new Date(t.created_at.replace(" ", "T") + "Z").toLocaleString()}
                          </span>
                        </td>
                        <td className="text-xs font-semibold">{t.seed_email || "—"}</td>
                        <td>
                          <span className="badge badge-brand badge-plain uppercase">{t.provider || "—"}</span>
                        </td>
                        <td>
                          <span className={`badge ${st.cls}`}>{st.label}</span>
                        </td>
                        <td>
                          <span className={`badge ${pl.cls}`}>{pl.label}</span>
                        </td>
                        <td>
                          {t.grade ? (
                            <span
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-sm font-black text-white"
                              style={{
                                background:
                                  t.grade === "A" || t.grade === "B"
                                    ? "var(--color-success)"
                                    : t.grade === "C"
                                      ? "var(--color-warning)"
                                      : "var(--color-danger)",
                              }}
                            >
                              {t.grade}
                            </span>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>
                        <td>
                          <div className="flex justify-end gap-1.5">
                            <button
                              onClick={() => {
                                uploadForRef.current = t.id;
                                fileRef.current?.click();
                              }}
                              className="btn btn-secondary !px-3 !py-1.5 !text-xs"
                            >
                              Upload .EML
                            </button>
                            {t.report_id && (
                              <button
                                onClick={() => openReport(t.report_id)}
                                className="btn btn-primary !px-3 !py-1.5 !text-xs"
                              >
                                Report
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <input
            ref={fileRef}
            type="file"
            accept=".eml,message/rfc822"
            className="hidden"
            onChange={(e) => onEml(e.target.files?.[0])}
          />
        </div>
      )}

      {/* ---------- seeds ---------- */}
      {tab === "seeds" && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="card overflow-hidden">
            <table className="data-table min-w-[560px]">
              <thead>
                <tr>
                  <th>Provider</th>
                  <th>Seed address</th>
                  <th>Note</th>
                  <th className="text-right"> </th>
                </tr>
              </thead>
              <tbody>
                {seeds.map((s) => {
                  const p = PROVIDERS.find((x) => x.id === s.provider) || PROVIDERS[4];
                  return (
                    <tr key={s.id}>
                      <td>
                        <span className="flex items-center gap-2 font-bold text-ink">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ background: p.color }} />
                          {p.label}
                        </span>
                      </td>
                      <td className="font-semibold">{s.email}</td>
                      <td className="text-xs text-muted">{s.note || "—"}</td>
                      <td className="text-right">
                        <button
                          onClick={() => removeSeed(s)}
                          className="text-xs font-semibold text-muted hover:text-[var(--color-danger)]"
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {seeds.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-sm text-muted">
                      Add the seed inboxes you control below.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <form onSubmit={addSeed} className="card card-pad space-y-3.5 h-fit">
            <h2 className="section-title">Add seed account</h2>
            <div>
              <label className="label">Provider</label>
              <select
                className="select"
                value={seedForm.provider}
                onChange={(e) => setSeedForm({ ...seedForm, provider: e.target.value })}
              >
                {PROVIDERS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Email you own</label>
              <input
                type="email"
                className="input"
                placeholder="your.seed@gmail.com"
                value={seedForm.email}
                onChange={(e) => setSeedForm({ ...seedForm, email: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="label">Note</label>
              <input
                className="input"
                placeholder="check Promotions tab too"
                value={seedForm.note}
                onChange={(e) => setSeedForm({ ...seedForm, note: e.target.value })}
              />
            </div>
            <button disabled={busy} className="btn btn-primary w-full">
              {busy ? "Adding…" : "Add seed"}
            </button>
          </form>
        </div>
      )}

      {/* ---------- new test ---------- */}
      {tab === "newTest" && (
        <form onSubmit={sendTest} className="card card-pad max-w-xl space-y-4">
          <h2 className="section-title">Send inbox placement test</h2>
          <div>
            <label className="label">To seed</label>
            <select
              className="select"
              value={testForm.seed_id}
              onChange={(e) => setTestForm({ ...testForm, seed_id: e.target.value })}
              required
            >
              {seeds.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.provider} — {s.email}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Subject</label>
            <input
              className="input"
              value={testForm.subject}
              onChange={(e) => setTestForm({ ...testForm, subject: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="label">From domain (must be authenticated)</label>
            <input
              className="input"
              placeholder="mail.yourdomain.com"
              value={testForm.from_domain}
              onChange={(e) => setTestForm({ ...testForm, from_domain: e.target.value })}
            />
          </div>
          <div className="rounded-xl bg-[var(--color-hover)] px-4 py-3 text-xs leading-relaxed text-ink-soft">
            {smtpLive ? (
              <>
                <strong>Live SMTP:</strong> the message goes out through your
                configured relay — open the seed inbox, then download the
                received message as .EML and attach it for analysis.
              </>
            ) : (
              <>
                <strong>Simulation mode:</strong> set <code>SMTP_HOST</code> to
                deliver for real. Simulated tests still produce a full analysis
                pipeline demo once you attach an .EML.
              </>
            )}
          </div>
          <button disabled={busy || !seeds.length} className="btn btn-primary">
            {busy ? "Sending…" : "🚀 Send test"}
          </button>
          {!seeds.length && (
            <p className="text-xs text-[var(--color-warn-fg)]">Add a seed account first (Seed accounts tab).</p>
          )}
        </form>
      )}

      {/* ---------- report modal ---------- */}
      {reportOpen && report && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[var(--color-overlay)] p-4 backdrop-blur-[2px]"
          onMouseDown={(e) => e.target === e.currentTarget && setReportOpen(false)}
        >
          <div className="fade-up my-8 w-full max-w-3xl rounded-2xl border border-line bg-surface shadow-2xl">
            <div className="flex items-start justify-between border-b border-line px-5 py-4">
              <div>
                <h3 className="text-base font-bold tracking-tight">{report.name}</h3>
                <p className="text-xs text-muted">
                  HappyDeliver-style deliverability report · spam engine{" "}
                  <strong>{report.spam_engine}</strong> · {report.spam_score} pts
                </p>
              </div>
              <button
                onClick={() => setReportOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-[var(--color-hover)]"
                aria-label="Close"
              >
                ✕
              </button>
            </div>
            <div className="px-5 py-4">
              <ReportCard report={report} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
