"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "./toast";
import { TEMPLATES } from "@/lib/templates";
import EmailBuilder from "./email-builder";

export default function CampaignForm({ lists, defaults, initialBody = "" }) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [contentTab, setContentTab] = useState("builder"); // builder | html
  const [ab, setAb] = useState({ on: false, subject: "", body: "" });
  const [form, setForm] = useState({
    name: "",
    subject: "",
    from_name: defaults.sender_name || "",
    from_email: defaults.sender_email || "",
    list_id: lists[0]?.id || "",
    body: initialBody || TEMPLATES[0].body,
    mode: "draft",
    scheduled_at: "",
  });
  const [error, setError] = useState("");

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(mode) {
    setBusy(mode);
    setError("");
    const variants =
      ab.on && ab.subject.trim()
        ? [
            { subject: form.subject, body: form.body },
            { subject: ab.subject.trim(), body: ab.body || form.body },
          ]
        : null;
    try {
      const payload = { ...form, mode, variants };
      if (mode === "schedule" && form.scheduled_at) {
        // datetime-local is wall-clock in the viewer's zone → send the UTC
        // instant; the API stores "YYYY-MM-DD HH:MM:SS" (UTC) which the
        // scheduler compares against UTC now.
        payload.scheduled_at = new Date(form.scheduled_at).toISOString();
      }
      const res = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create campaign");
      toast(
        mode === "now"
          ? "Campaign created and sent 🚀"
          : mode === "schedule"
            ? "Campaign scheduled ⏰"
            : "Draft saved",
        "success"
      );
      router.push(`/campaigns/${data.id}`);
      router.refresh();
    } catch (e) {
      setError(e.message);
      setBusy("");
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      {/* main */}
      <div className="space-y-5">
        <section className="card card-pad">
          <h2 className="section-title mb-4">Campaign details</h2>
          <div className="space-y-4">
            <div>
              <label className="label">Campaign name</label>
              <input
                className="input"
                placeholder="December Newsletter"
                value={form.name}
                onChange={set("name")}
                required
              />
            </div>
            <div>
              <label className="label">Subject line</label>
              <input
                className="input"
                placeholder="What's new this month ✨"
                value={form.subject}
                onChange={set("subject")}
                required
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">From name</label>
                <input className="input" value={form.from_name} onChange={set("from_name")} />
              </div>
              <div>
                <label className="label">From email</label>
                <input
                  type="email"
                  className="input"
                  value={form.from_email}
                  onChange={set("from_email")}
                />
              </div>
            </div>
            <div>
              <label className="label">Audience list</label>
              <select className="select" value={form.list_id} onChange={set("list_id")}>
                <option value="">All subscribed contacts</option>
                {lists.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} ({l.contact_count})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        <section className="card card-pad">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div>
                <h2 className="section-title">Email content</h2>
                <p className="section-sub">Drag-and-drop blocks or raw HTML.</p>
              </div>
              <div className="flex gap-1 rounded-full border border-line bg-[var(--color-hover)] p-1">
                {[
                  ["builder", "🧱 Builder"],
                  ["html", "&lt;/&gt; HTML"],
                ].map(([id, label]) => (
                  <button
                    key={id}
                    onClick={() => setContentTab(id)}
                    className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
                      contentTab === id ? "text-white" : "text-muted hover:text-ink"
                    }`}
                    style={
                      contentTab === id
                        ? {
                            background:
                              "linear-gradient(115deg, var(--color-brand-from), var(--color-brand-to))",
                          }
                        : undefined
                    }
                    dangerouslySetInnerHTML={{ __html: label }}
                  />
                ))}
              </div>
            </div>
            <select
              className="select !w-auto !py-2 text-xs font-bold"
              value=""
              onChange={(e) => {
                const t = TEMPLATES.find((x) => x.id === e.target.value);
                if (t) {
                  setForm({ ...form, body: t.body });
                  setContentTab("html");
                  toast(`Loaded “${t.name}” template`);
                }
              }}
            >
              <option value="">Start from template…</option>
              {TEMPLATES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          {contentTab === "builder" ? (
            <EmailBuilder
              initialHtml={form.body}
              onChange={(html) => setForm((f) => ({ ...f, body: html }))}
            />
          ) : (
            <textarea
              className="textarea !min-h-[300px]"
              value={form.body}
              onChange={set("body")}
              spellCheck={false}
            />
          )}
        </section>
      </div>

      {/* right rail */}
      <div className="space-y-5 lg:sticky lg:top-24 lg:self-start">
        <section className="card card-pad">
          <h2 className="section-title mb-4">Delivery</h2>
          <div className="space-y-2.5">
            {[
              { id: "draft", label: "Save as draft", desc: "Finish it later from the list" },
              { id: "schedule", label: "Schedule", desc: "Send automatically at a set time" },
              { id: "now", label: "Send now", desc: "Deliver immediately to the audience" },
            ].map((opt) => (
              <label
                key={opt.id}
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${
                  form.mode === opt.id
                    ? "border-transparent bg-[var(--color-active)]"
                    : "border-line hover:border-[var(--color-line-strong)]"
                }`}
                style={
                  form.mode === opt.id
                    ? { boxShadow: "inset 0 0 0 2px var(--color-brand)" }
                    : undefined
                }
              >
                <input
                  type="radio"
                  name="mode"
                  className="mt-1 accent-[var(--color-brand)]"
                  checked={form.mode === opt.id}
                  onChange={() => setForm({ ...form, mode: opt.id })}
                />
                <span>
                  <span className="block text-[13px] font-bold text-ink">{opt.label}</span>
                  <span className="block text-xs text-muted">{opt.desc}</span>
                </span>
              </label>
            ))}
          </div>

          {form.mode === "schedule" && (
            <div className="mt-3">
              <label className="label">Send at</label>
              <input
                type="datetime-local"
                className="input"
                value={form.scheduled_at}
                onChange={set("scheduled_at")}
                required={form.mode === "schedule"}
              />
            </div>
          )}

          {/* A/B testing */}
          <label className="mt-3 flex cursor-pointer items-center gap-2.5 rounded-xl border border-line px-3.5 py-3">
            <input
              type="checkbox"
              className="accent-[var(--color-brand)]"
              checked={ab.on}
              onChange={(e) => setAb({ ...ab, on: e.target.checked })}
            />
            <span>
              <span className="block text-[13px] font-bold text-ink">A/B test</span>
              <span className="block text-[11px] text-muted">
                Split audience 50/50 · winner by open rate
              </span>
            </span>
          </label>
          {ab.on && (
            <div className="mt-2.5 space-y-2.5 rounded-xl bg-[var(--color-active)] p-3.5">
              <div>
                <label className="label">Variant B — subject</label>
                <input
                  className="input !py-2"
                  placeholder="Alternative subject line"
                  value={ab.subject}
                  onChange={(e) => setAb({ ...ab, subject: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Variant B — body (optional)</label>
                <textarea
                  className="textarea !min-h-[70px]"
                  placeholder="Leave empty to reuse variant A's content"
                  value={ab.body}
                  onChange={(e) => setAb({ ...ab, body: e.target.value })}
                />
              </div>
            </div>
          )}

          {error && (
            <p className="mt-3 rounded-xl bg-[var(--color-fail-bg)] px-3.5 py-2.5 text-sm font-medium text-[var(--color-fail-fg)]">
              {error}
            </p>
          )}

          <button
            onClick={() => submit(form.mode)}
            disabled={!!busy}
            className="btn btn-primary mt-4 w-full"
          >
            {busy
              ? "Working…"
              : form.mode === "now"
                ? "Create & send now"
                : form.mode === "schedule"
                  ? "Schedule campaign"
                  : "Save draft"}
          </button>
          <p className="mt-3 text-center text-[11px] leading-relaxed text-muted">
            Sending runs on your own mail server — no per-email fees, no
            provider lock-in.
          </p>
        </section>
      </div>
    </div>
  );
}
