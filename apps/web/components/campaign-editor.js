"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import EmailBuilder from "@/components/email-builder";
import { toast } from "@/components/toast";

/* Inline campaign content editor: name + subject + the full email builder
   (drag & drop blocks, HTML tab, live preview). Saves through
   PATCH /api/campaigns/[id] — the same route the campaign form uses. */
export default function CampaignEditor({ campaign }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(campaign.name || "");
  const [subject, setSubject] = useState(campaign.subject || "");
  const [html, setHtml] = useState(campaign.body || "");
  const [saving, setSaving] = useState(false);

  function openEditor() {
    setName(campaign.name || "");
    setSubject(campaign.subject || "");
    setHtml(campaign.body || "");
    setOpen(true);
  }

  async function save() {
    if (!name.trim()) {
      toast("Campaign name is required", "error");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/campaigns/${campaign.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          subject,
          body: html,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Save failed");
      toast("Content saved", "success");
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast(e.message, "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button className="btn btn-secondary" onClick={openEditor}>
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className="h-4 w-4"
        >
          <path d="M12 20h9" strokeLinecap="round" />
          <path
            d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        Edit content
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-overlay)] p-4 backdrop-blur-[2px]">
          <div className="card fade-up flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden">
            <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
              <div>
                <h2 className="section-title">Edit campaign content</h2>
                <p className="section-sub">
                  HTML or drag-and-drop blocks — saved to this campaign.
                </p>
              </div>
              <button className="btn btn-ghost" onClick={() => setOpen(false)}>
                Close
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
              <div className="mb-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="campaign-editor-name">
                    Campaign name
                  </label>
                  <input
                    id="campaign-editor-name"
                    className="input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Newsletter — December"
                  />
                </div>
                <div>
                  <label className="label" htmlFor="campaign-editor-subject">
                    Subject line
                  </label>
                  <input
                    id="campaign-editor-subject"
                    className="input"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="What happened this month"
                  />
                </div>
              </div>
              <EmailBuilder initialHtml={html} onChange={setHtml} />
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-4">
              <button
                className="btn btn-ghost"
                onClick={() => setOpen(false)}
                disabled={saving}
              >
                Cancel
              </button>
              <button
                className="btn btn-primary"
                onClick={save}
                disabled={saving}
              >
                {saving ? "Saving…" : "Save content"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
