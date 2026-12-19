"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "./toast";
import { formatNumber } from "@/lib/util";

const TRIGGERS = [
  "New subscriber",
  "Signed up for trial",
  "No open in 60 days",
  "No purchase in 90 days",
  "Abandoned cart",
  "Birthday / anniversary",
];

function Modal({ title, onClose, children }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-overlay)] p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="fade-up w-full max-w-md rounded-2xl border border-line bg-surface shadow-2xl">
        <div className="flex items-start justify-between border-b border-line px-5 py-4">
          <h3 className="text-base font-bold tracking-tight">{title}</h3>
          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-[var(--color-hover)] hover:text-ink"
            aria-label="Close"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4">
              <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

export default function AutomationsGrid({ automations }) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [form, setForm] = useState({ name: "", trigger: TRIGGERS[0], steps: 3 });

  async function toggle(a) {
    const next = a.status === "active" ? "paused" : "active";
    setBusyId(a.id);
    try {
      const res = await fetch(`/api/automations/${a.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      if (!res.ok) throw new Error("Update failed");
      toast(next === "active" ? `“${a.name}” activated ⚡` : `“${a.name}” paused`, "success");
      router.refresh();
    } catch (e) {
      toast(e.message, "error");
    } finally {
      setBusyId(null);
    }
  }

  async function remove(a) {
    if (!confirm(`Delete automation "${a.name}"?`)) return;
    const res = await fetch(`/api/automations/${a.id}`, { method: "DELETE" });
    if (res.ok) {
      toast("Automation deleted");
      router.refresh();
    } else toast("Delete failed", "error");
  }

  async function create(e) {
    e.preventDefault();
    setBusyId("new");
    try {
      const res = await fetch("/api/automations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Create failed");
      toast("Automation created — activate it when ready", "success");
      setCreating(false);
      setForm({ name: "", trigger: TRIGGERS[0], steps: 3 });
      router.refresh();
    } catch (e2) {
      toast(e2.message, "error");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {/* new automation tile */}
        <button
          onClick={() => setCreating(true)}
          className="grid-dots flex min-h-[190px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line-strong bg-surface/60 text-ink-soft transition hover:border-[var(--color-brand)] hover:text-ink"
        >
          <span
            className="flex h-11 w-11 items-center justify-center rounded-full text-xl font-bold text-white"
            style={{
              background: "linear-gradient(135deg, var(--color-brand-from), var(--color-brand-to))",
            }}
          >
            +
          </span>
          <span className="text-sm font-bold">New automation</span>
          <span className="text-xs text-muted">Trigger → email → delay → email…</span>
        </button>

        {automations.map((a) => {
          const on = a.status === "active";
          return (
            <article key={a.id} className="card card-pad flex flex-col">
              <div className="flex items-start justify-between gap-3">
                <span
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-white"
                  style={{
                    background: on
                      ? "linear-gradient(135deg, var(--color-brand-from), var(--color-brand-to))"
                      : "var(--color-line-strong)",
                  }}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
                    <path d="M13 2.5 5 13.5h6l-1 8 8-11h-6l1-8z" strokeLinejoin="round" />
                  </svg>
                </span>
                <button
                  onClick={() => toggle(a)}
                  disabled={busyId === a.id}
                  className={`switch ${on ? "on" : ""}`}
                  role="switch"
                  aria-checked={on}
                  aria-label={`${on ? "Pause" : "Activate"} ${a.name}`}
                />
              </div>

              <h2 className="mt-3.5 text-[15px] font-bold tracking-tight text-ink">
                {a.name}
              </h2>
              <p className="mt-1 text-xs text-muted">
                Trigger: <span className="font-semibold text-ink-soft">{a.trigger}</span> ·{" "}
                {a.steps} steps
              </p>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-[var(--color-hover)] px-3 py-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                    Enrolled
                  </p>
                  <p className="text-lg font-bold tabular-nums text-ink">
                    {formatNumber(a.enrolled)}
                  </p>
                </div>
                <div className="rounded-xl bg-[var(--color-hover)] px-3 py-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
                    Open rate
                  </p>
                  <p
                    className="text-lg font-bold tabular-nums"
                    style={{ color: on ? "var(--color-brand)" : "var(--color-muted)" }}
                  >
                    {a.open_rate ? `${Math.round(a.open_rate)}%` : "—"}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between">
                <span className={`badge ${on ? "badge-green" : "badge-gray"}`}>
                  {on ? "Running" : "Paused"}
                </span>
                <button
                  onClick={() => remove(a)}
                  className="text-xs font-semibold text-muted hover:text-[var(--color-danger)]"
                >
                  Delete
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {creating && (
        <Modal title="New automation" onClose={() => setCreating(false)}>
          <form onSubmit={create} className="space-y-3.5">
            <div>
              <label className="label">Name *</label>
              <input
                className="input"
                placeholder="e.g. Win-back flow"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
                autoFocus
              />
            </div>
            <div>
              <label className="label">Trigger *</label>
              <select
                className="select"
                value={form.trigger}
                onChange={(e) => setForm({ ...form, trigger: e.target.value })}
              >
                {TRIGGERS.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Steps</label>
              <input
                type="number"
                min="1"
                max="12"
                className="input"
                value={form.steps}
                onChange={(e) => setForm({ ...form, steps: e.target.value })}
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setCreating(false)} className="btn btn-secondary">
                Cancel
              </button>
              <button disabled={busyId === "new"} className="btn btn-primary">
                {busyId === "new" ? "Creating…" : "Create automation"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
