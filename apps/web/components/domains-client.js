"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "./toast";
import { formatDate } from "@/lib/util";

function CopyButton({ value, label }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      toast(`${label} copied`, "success");
    } catch {
      toast("Clipboard unavailable", "error");
    }
  }
  return (
    <button
      onClick={copy}
      className="flex h-7 w-7 flex-none items-center justify-center rounded-lg text-muted hover:bg-[var(--color-hover)] hover:text-ink"
      aria-label={`Copy ${label}`}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4">
        <rect x="9" y="9" width="11" height="11" rx="2" />
        <path d="M5 15V6a2 2 0 0 1 2-2h9" strokeLinecap="round" />
      </svg>
    </button>
  );
}

export default function DomainsClient({ domains }) {
  const router = useRouter();
  const [domain, setDomain] = useState("");
  const [busy, setBusy] = useState(false);
  const [verifyingId, setVerifyingId] = useState(null);

  const verifiedCount = domains.filter((d) => d.status === "verified").length;

  async function addDomain(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/domains", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not add domain");
      toast("Domain added — publish the DNS records below", "success");
      setDomain("");
      router.refresh();
    } catch (e2) {
      toast(e2.message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function verify(d) {
    setVerifyingId(d.id);
    try {
      const res = await fetch(`/api/domains/${d.id}/verify`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Verification failed");
      const issues = data.report?.issues || [];
      // Only claim success when the live DNS check actually passed.
      if (data.status === "verified") {
        toast(`${d.domain} verified ✅`, "success");
      } else if (issues.length > 0) {
        toast(
          `Not verified yet — ${issues[0]}${issues.length > 1 ? ` (+${issues.length - 1} more)` : ""}`,
          "error"
        );
      } else {
        toast(`No DNS records found for ${d.domain} yet`, "error");
      }
      router.refresh();
    } catch (e2) {
      toast(e2.message, "error");
    } finally {
      setVerifyingId(null);
    }
  }

  async function remove(d) {
    if (!confirm(`Remove ${d.domain}? Sending to it will stop.`)) return;
    const res = await fetch(`/api/domains/${d.id}`, { method: "DELETE" });
    if (res.ok) {
      toast("Domain removed");
      router.refresh();
    } else toast("Delete failed", "error");
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Sending domains</h1>
          <p className="mt-1 text-sm text-muted">
            {verifiedCount} of {domains.length} verified · authenticate with
            SPF, DKIM and DMARC to land in the inbox.
          </p>
        </div>
        <form onSubmit={addDomain} className="flex items-center gap-2">
          <input
            className="input !w-64"
            placeholder="mail.yourdomain.com"
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
            required
          />
          <button disabled={busy} className="btn btn-primary">
            {busy ? "Adding…" : "+ Add domain"}
          </button>
        </form>
      </div>

      {domains.length === 0 && (
        <div className="grid-dots card flex flex-col items-center justify-center py-16 text-center">
          <p className="text-sm font-bold text-ink">No sending domains yet</p>
          <p className="mt-1 max-w-sm text-xs text-muted">
            Add the domain you send from. We'll give you the DNS records to
            publish, then verify them.
          </p>
        </div>
      )}

      <div className="space-y-5">
        {domains.map((d) => {
          const ok = d.status === "verified";
          let report = null;
          try {
            report = d.report
              ? typeof d.report === "string"
                ? JSON.parse(d.report)
                : d.report
              : null;
          } catch {
            report = null;
          }
          const records = [
            { type: "MX", host: "@", value: `mail.${d.domain}`, label: "MX" },
            { type: "TXT", host: "@", value: d.spf, label: "SPF" },
            { type: "TXT", host: "melaj._domainkey", value: d.dkim, label: "DKIM" },
            { type: "TXT", host: "_dmarc", value: d.dmarc, label: "DMARC" },
          ];
          return (
            <section key={d.id} className="card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
                <div className="flex items-center gap-3">
                  <span
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-white"
                    style={{
                      background: ok
                        ? "linear-gradient(135deg, var(--color-brand-from), var(--color-brand-to))"
                        : "var(--color-line-strong)",
                    }}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5">
                      <circle cx="12" cy="12" r="8.5" />
                      <path d="M3.5 12h17M12 3.5c2.4 2.3 3.6 5.2 3.6 8.5s-1.2 6.2-3.6 8.5c-2.4-2.3-3.6-5.2-3.6-8.5S9.6 5.8 12 3.5z" />
                    </svg>
                  </span>
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="text-base font-bold tracking-tight">{d.domain}</h2>
                      <span className={`badge ${ok ? "badge-green" : "badge-amber"}`}>
                        {ok ? "Verified" : "Pending DNS"}
                      </span>
                    </div>
                    <p className="text-xs text-muted">
                      Added {formatDate(d.created_at)}
                      {ok && d.verified_at ? ` · verified ${formatDate(d.verified_at)}` : ""}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {!ok && (
                    <button
                      onClick={() => verify(d)}
                      disabled={verifyingId === d.id}
                      className="btn btn-primary"
                    >
                      {verifyingId === d.id ? "Checking DNS…" : "Verify now"}
                    </button>
                  )}
                  <button onClick={() => remove(d)} className="btn btn-ghost text-[var(--color-danger)]">
                    Remove
                  </button>
                </div>
              </div>

              <div className="px-5 py-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted">
                    DNS records to publish
                  </p>
                  {!ok && (
                    <p className="text-[11px] text-muted">
                      DNS changes can take up to 24h to propagate.
                    </p>
                  )}
                </div>
                <div className="overflow-x-auto">
                  <table className="data-table min-w-[640px] !bg-transparent">
                    <thead>
                      <tr>
                        <th>Type</th>
                        <th>Host</th>
                        <th>Value</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {records.map((r) => (
                        <tr key={r.label}>
                          <td>
                            <span className="badge badge-brand badge-plain">{r.type}</span>
                          </td>
                          <td className="font-mono text-xs font-semibold">{r.host}</td>
                          <td>
                            <span className="block max-w-[380px] truncate font-mono text-xs text-ink-soft">
                              {r.value}
                            </span>
                          </td>
                          <td>
                            <CopyButton value={r.value} label={r.label} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {report && (
                  <div className="mt-4 rounded-xl border border-line p-4">
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                        Last live check
                        {d.checked_at ? ` · ${formatDate(d.checked_at)}` : ""}
                      </p>
                      <span
                        className={`badge ${
                          report.score >= 80
                            ? "badge-green"
                            : report.score >= 50
                              ? "badge-amber"
                              : "badge-red"
                        }`}
                      >
                        Score {report.score}/100
                      </span>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {[
                        ["MX", !!report.mx?.ok],
                        ["SPF", !!report.spf?.found],
                        ["DKIM", (report.dkim?.selectors || []).length > 0],
                        ["DMARC", !!report.dmarc?.found],
                      ].map(([label, good]) => (
                        <div
                          key={label}
                          className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-xs"
                        >
                          <span
                            className={`h-1.5 w-1.5 flex-none rounded-full ${
                              good
                                ? "bg-[var(--color-pass-fg)]"
                                : "bg-[var(--color-fail-fg)]"
                            }`}
                          />
                          <span className="font-bold text-ink">{label}</span>
                          <span className="text-muted">
                            {good ? "found" : "missing"}
                          </span>
                        </div>
                      ))}
                    </div>
                    {report.issues?.length > 0 && (
                      <ul className="mt-2.5 space-y-1">
                        {report.issues.map((issue) => (
                          <li
                            key={issue}
                            className="flex gap-2 text-xs text-[var(--color-fail-fg)]"
                          >
                            <span aria-hidden="true">•</span>
                            <span>{issue}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
                {!report && !ok && (
                  <p className="mt-3 text-xs text-muted">
                    Press &ldquo;Verify now&rdquo; to run a live DNS check of
                    these records.
                  </p>
                )}

                {ok && (
                  <div className="mt-4 flex items-center gap-2.5 rounded-xl bg-[var(--color-pass-bg)] px-4 py-3 text-[13px] font-semibold text-[var(--color-pass-fg)]">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--color-success)] text-[11px] text-white">
                      ✓
                    </span>
                    {d.domain} is authenticated — mail from this domain will
                    sign with DKIM and pass SPF.
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
