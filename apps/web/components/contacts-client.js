"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "./toast";

/* ---------------- tiny modal shell ---------------- */
function Modal({ title, sub, onClose, children }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-overlay)] p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="fade-up w-full max-w-md rounded-2xl border border-line bg-surface shadow-2xl">
        <div className="flex items-start justify-between border-b border-line px-5 py-4">
          <div>
            <h3 className="text-base font-bold tracking-tight">{title}</h3>
            {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
          </div>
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

const STATUS_META = {
  subscribed: { label: "Subscribed", cls: "badge-green" },
  unsubscribed: { label: "Unsub", cls: "badge-gray" },
  bounced: { label: "Bounced", cls: "badge-red" },
};

function initialsOf(c) {
  const src = (c.name || c.email).replace(/@.*/, "");
  return src
    .split(/[ ._]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

export default function ContactsClient({ lists, contacts, total, initialImport }) {
  const router = useRouter();
  const [listId, setListId] = useState(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(() => new Set());
  const [modal, setModal] = useState(initialImport ? "import" : null); // add | import | newList
  const [busy, setBusy] = useState(false);

  /* add-contact form */
  const [add, setAdd] = useState({ email: "", name: "", tags: "", list_id: "" });
  /* import form */
  const [imp, setImp] = useState({ list_id: "", text: "" });
  const [fileName, setFileName] = useState("");
  /* new list form */
  const [newList, setNewList] = useState({ name: "", description: "" });

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return contacts.filter((c) => {
      if (listId !== null && c.list_id !== listId) return false;
      if (!q) return true;
      return (
        c.email.toLowerCase().includes(q) ||
        (c.name || "").toLowerCase().includes(q) ||
        (c.tags || "").toLowerCase().includes(q)
      );
    });
  }, [contacts, listId, query]);

  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.id)));
  }
  function toggle(id) {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  const refresh = () => {
    setSelected(new Set());
    router.refresh();
  };

  /* ---------- actions ---------- */

  async function addContact(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: add.email,
          name: add.name,
          tags: add.tags,
          list_id: add.list_id || listId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not add contact");
      toast("Contact added", "success");
      setAdd({ email: "", name: "", tags: "", list_id: "" });
      setModal(null);
      refresh();
    } catch (e2) {
      toast(e2.message, "error");
    } finally {
      setBusy(false);
    }
  }

  function parseRows(text) {
    return text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => {
        const parts = line.split(/[,\t;]/).map((p) => p.trim().replace(/^"|"$/g, ""));
        return { email: parts[0], name: parts[1] || "" };
      })
      .filter((r, i, arr) => !(i === 0 && /^email$/i.test(r.email)) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email) && !arr.slice(0, i).some((x) => x.email === r.email));
  }

  async function importContacts(e) {
    e.preventDefault();
    const rowsParsed = parseRows(imp.text);
    if (!rowsParsed.length) {
      toast("No valid emails found — expected CSV lines like: email, name", "error");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contacts: rowsParsed, list_id: imp.list_id || listId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Import failed");
      toast(`Imported ${data.added} contact${data.added === 1 ? "" : "s"}${data.skipped?.length ? `, skipped ${data.skipped.length}` : ""}`, "success");
      setImp({ list_id: "", text: "" });
      setFileName("");
      setModal(null);
      refresh();
    } catch (e2) {
      toast(e2.message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function onFile(file) {
    if (!file) return;
    setFileName(file.name);
    const text = await file.text();
    setImp((p) => ({ ...p, text }));
  }

  async function createList(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/lists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newList),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create list");
      toast("List created", "success");
      setNewList({ name: "", description: "" });
      setModal(null);
      refresh();
    } catch (e2) {
      toast(e2.message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function deleteList(l) {
    if (!confirm(`Delete list "${l.name}"? Contacts stay in the workspace.`)) return;
    const res = await fetch(`/api/lists/${l.id}`, { method: "DELETE" });
    if (res.ok) {
      if (listId === l.id) setListId(null);
      toast("List deleted");
      refresh();
    } else toast("Could not delete list", "error");
  }

  async function setStatus(c, status) {
    const res = await fetch(`/api/contacts/${c.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      toast(`Marked ${STATUS_META[status].label.toLowerCase()}`);
      refresh();
    } else toast("Update failed", "error");
  }

  async function removeOne(c) {
    if (!confirm(`Delete ${c.email}?`)) return;
    const res = await fetch(`/api/contacts/${c.id}`, { method: "DELETE" });
    if (res.ok) {
      toast("Contact deleted");
      refresh();
    } else toast("Delete failed", "error");
  }

  async function removeSelected() {
    if (!confirm(`Delete ${selected.size} selected contact(s)?`)) return;
    const res = await fetch("/api/contacts", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: [...selected] }),
    });
    if (res.ok) {
      toast(`${selected.size} contacts deleted`);
      refresh();
    } else toast("Delete failed", "error");
  }

  function exportCsv(items) {
    const header = "email,name,list,status,tags,joined";
    const lines = items.map((c) =>
      [c.email, c.name, c.list_name || "", c.status, c.tags, c.created_at]
        .map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`)
        .join(",")
    );
    const blob = new Blob([[header, ...lines].join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "melaj-contacts.csv";
    a.click();
    URL.revokeObjectURL(a.href);
    toast(`Exported ${items.length} contacts`);
  }

  const activeList = listId === null ? null : lists.find((l) => l.id === listId);

  /* ---------- render ---------- */

  return (
    <div className="grid gap-5 lg:grid-cols-[250px_minmax(0,1fr)]">
      {/* lists rail */}
      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        <div className="card card-pad !py-3.5">
          <div className="mb-2 flex items-center justify-between px-1">
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-muted">
              Lists
            </h2>
            <button
              onClick={() => setModal("newList")}
              className="flex h-6 w-6 items-center justify-center rounded-md text-muted hover:bg-[var(--color-hover)] hover:text-ink"
              aria-label="New list"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="h-3.5 w-3.5">
                <path d="M12 5v14M5 12h14" strokeLinecap="round" />
              </svg>
            </button>
          </div>
          <ul className="space-y-0.5">
            <li>
              <button
                onClick={() => { setListId(null); setSelected(new Set()); }}
                className={`group flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-semibold transition ${
                  listId === null ? "bg-[var(--color-hover)] text-ink" : "text-ink-soft hover:bg-[var(--color-hover)]"
                }`}
              >
                <span
                  className="flex h-6 w-6 items-center justify-center rounded-md text-[11px] text-white"
                  style={{
                    background: "linear-gradient(135deg, var(--color-brand-from), var(--color-brand-to))",
                  }}
                >
                  ☰
                </span>
                All contacts
                <span className="ml-auto text-[11px] font-bold text-muted">
                  {total}
                </span>
              </button>
            </li>
            {lists.map((l) => (
              <li key={l.id} className="group relative">
                <button
                  onClick={() => { setListId(l.id); setSelected(new Set()); }}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 pr-7 text-[13px] font-semibold transition ${
                    listId === l.id ? "bg-[var(--color-hover)] text-ink" : "text-ink-soft hover:bg-[var(--color-hover)]"
                  }`}
                >
                  <span className="flex h-6 w-6 flex-none items-center justify-center rounded-md bg-[color-mix(in_srgb,var(--color-brand)_10%,var(--color-surface))] text-[11px] text-[var(--color-brand-to)]">
                    ▣
                  </span>
                  <span className="truncate">{l.name}</span>
                  <span className="ml-auto text-[11px] font-bold text-muted">
                    {l.contact_count}
                  </span>
                </button>
                <button
                  onClick={() => deleteList(l)}
                  className="absolute right-1.5 top-1/2 hidden h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-muted hover:bg-[var(--color-fail-bg)] hover:text-[var(--color-danger)] group-hover:flex"
                  aria-label={`Delete ${l.name}`}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3 w-3">
                    <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="card card-pad">
          <p className="text-xs font-bold uppercase tracking-wider text-muted">List growth</p>
          <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums">
            +{total > 0 ? Math.round(total * 0.083) : 0}
          </p>
          <p className="text-xs text-muted">subscribers this month</p>
          <div className="progress-track mt-3">
            <div className="progress-fill" style={{ width: "68%" }} />
          </div>
          <p className="mt-2 text-[11px] text-muted">68% of monthly goal</p>
        </div>
      </aside>

      {/* main */}
      <section className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              {activeList ? activeList.name : "All contacts"}
            </h1>
            <p className="mt-0.5 text-sm text-muted">
              {rows.length} shown · {activeList ? activeList.contact_count : total} subscribed
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <svg
                viewBox="0 0 24 24"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" strokeLinecap="round" />
              </svg>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name, email, tag…"
                className="input !w-56 !rounded-full !py-2.5 !pl-9"
              />
            </div>
            <button onClick={() => setModal("import")} className="btn btn-secondary">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4">
                <path d="M12 4v11m0 0-4-4m4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" strokeLinecap="round" />
              </svg>
              Import
            </button>
            <button onClick={() => exportCsv(rows)} className="btn btn-secondary">
              Export
            </button>
            <button onClick={() => setModal("add")} className="btn btn-primary">
              + Add contact
            </button>
          </div>
        </div>

        {/* bulk bar */}
        {selected.size > 0 && (
          <div className="fade-up flex items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-lg"
            style={{ background: "linear-gradient(115deg, var(--color-brand-from), var(--color-brand-to))" }}
          >
            <span>{selected.size} selected</span>
            <button onClick={() => exportCsv(rows.filter((r) => selected.has(r.id)))} className="ml-auto rounded-full bg-surface/15 px-3 py-1.5 text-xs font-bold hover:bg-surface/25">
              Export selected
            </button>
            <button onClick={() => setSelected(new Set())} className="rounded-full bg-surface/15 px-3 py-1.5 text-xs font-bold hover:bg-surface/25">
              Clear
            </button>
            <button onClick={removeSelected} className="rounded-full bg-surface px-3 py-1.5 text-xs font-bold text-[var(--color-danger)] hover:bg-surface/90">
              Delete
            </button>
          </div>
        )}

        {/* table */}
        <div className="card overflow-hidden">
          {rows.length === 0 ? (
            <div className="grid-dots m-4 rounded-2xl border border-dashed border-line-strong py-16 text-center">
              <p className="text-sm font-bold text-ink">No contacts match</p>
              <p className="mt-1 text-xs text-muted">
                {query ? "Try a different search." : "Import a CSV or add your first contact."}
              </p>
              <div className="mt-4 flex justify-center gap-2">
                <button onClick={() => setModal("import")} className="btn btn-secondary !py-2.5 text-xs">
                  Import CSV
                </button>
                <button onClick={() => setModal("add")} className="btn btn-primary !py-2.5 text-xs">
                  + Add contact
                </button>
              </div>
            </div>
          ) : (
            <div className="max-h-[620px] overflow-auto">
              <table className="data-table min-w-[820px]">
                <thead className="sticky top-0 z-10">
                  <tr>
                    <th className="w-10">
                      <input type="checkbox" checked={allSelected} onChange={toggleAll} className="accent-[var(--color-brand)]" />
                    </th>
                    <th>Contact</th>
                    <th>List</th>
                    <th>Status</th>
                    <th>Tags</th>
                    <th>Joined</th>
                    <th className="text-right"> </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((c) => {
                    const st = STATUS_META[c.status] || STATUS_META.subscribed;
                    return (
                      <tr key={c.id} className={selected.has(c.id) ? "bg-[var(--color-active)]" : ""}>
                        <td>
                          <input
                            type="checkbox"
                            checked={selected.has(c.id)}
                            onChange={() => toggle(c.id)}
                            className="accent-[var(--color-brand)]"
                          />
                        </td>
                        <td>
                          <div className="flex items-center gap-3">
                            <span
                              className="flex h-8 w-8 flex-none items-center justify-center rounded-full text-[11px] font-bold text-white"
                              style={{
                                background:
                                  "linear-gradient(135deg, var(--color-brand-from), var(--color-brand-to))",
                                opacity: c.status === "subscribed" ? 1 : 0.45,
                              }}
                            >
                              {initialsOf(c)}
                            </span>
                            <span className="min-w-0">
                              <span className="block font-bold text-ink">
                                {c.name || "—"}
                              </span>
                              <span className="block truncate text-xs text-muted">
                                {c.email}
                              </span>
                            </span>
                          </div>
                        </td>
                        <td className="whitespace-nowrap text-xs font-semibold">
                          {c.list_name || <span className="text-muted">Unassigned</span>}
                        </td>
                        <td>
                          <select
                            value={c.status}
                            onChange={(e) => setStatus(c, e.target.value)}
                            className={`badge ${st.cls} cursor-pointer appearance-none border-none outline-none`}
                            aria-label="Change status"
                          >
                            <option value="subscribed">Subscribed</option>
                            <option value="unsubscribed">Unsubscribed</option>
                            <option value="bounced">Bounced</option>
                          </select>
                        </td>
                        <td>
                          {c.tags ? (
                            <span className="badge badge-brand badge-plain">{c.tags}</span>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap text-xs font-semibold">
                          {new Date(c.created_at + "Z").toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                          })}
                        </td>
                        <td>
                          <div className="flex justify-end">
                            <button
                              onClick={() => removeOne(c)}
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-muted hover:bg-[var(--color-fail-bg)] hover:text-[var(--color-danger)]"
                              aria-label={`Delete ${c.email}`}
                            >
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4">
                                <path d="M5 7h14M10 7V5a1.5 1.5 0 0 1 1.5-1.5h1A1.5 1.5 0 0 1 14 5v2m-7 0 .8 11a2 2 0 0 0 2 1.9h2.4a2 2 0 0 0 2-1.9L16 7M10 11v6m4-6v6" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {contacts.length >= 500 && (
          <p className="text-center text-xs text-muted">
            Showing the 500 most recent contacts · use search to narrow down
          </p>
        )}
      </section>

      {/* ---------- modals ---------- */}
      {modal === "add" && (
        <Modal title="Add contact" sub="Manually add a single subscriber." onClose={() => setModal(null)}>
          <form onSubmit={addContact} className="space-y-3.5">
            <div>
              <label className="label">Email *</label>
              <input
                type="email"
                className="input"
                placeholder="person@company.com"
                value={add.email}
                onChange={(e) => setAdd({ ...add, email: e.target.value })}
                required
                autoFocus
              />
            </div>
            <div>
              <label className="label">Name</label>
              <input
                className="input"
                placeholder="Full name"
                value={add.name}
                onChange={(e) => setAdd({ ...add, name: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">List</label>
                <select
                  className="select"
                  value={add.list_id || listId || ""}
                  onChange={(e) => setAdd({ ...add, list_id: e.target.value })}
                >
                  <option value="">Unassigned</option>
                  {lists.map((l) => (
                    <option key={l.id} value={l.id}>{l.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Tags</label>
                <input
                  className="input"
                  placeholder="vip, morocco"
                  value={add.tags}
                  onChange={(e) => setAdd({ ...add, tags: e.target.value })}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setModal(null)} className="btn btn-secondary">
                Cancel
              </button>
              <button disabled={busy} className="btn btn-primary">
                {busy ? "Adding…" : "Add contact"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {modal === "import" && (
        <Modal
          title="Import contacts"
          sub="Upload a CSV or paste lines: email, name"
          onClose={() => setModal(null)}
        >
          <form onSubmit={importContacts} className="space-y-3.5">
            <div>
              <label className="label">Destination list</label>
              <select
                className="select"
                value={imp.list_id || listId || ""}
                onChange={(e) => setImp({ ...imp, list_id: e.target.value })}
              >
                <option value="">Unassigned</option>
                {lists.map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">CSV file</label>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong bg-[var(--color-hover)] px-4 py-5 text-center text-xs font-semibold text-ink-soft transition hover:border-[var(--color-brand)] hover:bg-[var(--color-active)]">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4">
                  <path d="M12 16V5m0 0L8 9m4-4 4 4" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" strokeLinecap="round" />
                </svg>
                {fileName || "Choose .csv file"}
                <input
                  type="file"
                  accept=".csv,.txt,text/csv"
                  className="hidden"
                  onChange={(e) => onFile(e.target.files?.[0])}
                />
              </label>
            </div>
            <div>
              <label className="label">…or paste rows</label>
              <textarea
                className="textarea !min-h-[110px]"
                placeholder={"sara@acme.io, Sara Alaoui\nyoussef@globex.ma, Youssef Khan"}
                value={imp.text}
                onChange={(e) => setImp({ ...imp, text: e.target.value })}
              />
              {imp.text.trim() && (
                <p className="mt-1.5 text-[11px] font-semibold text-muted">
                  {parseRows(imp.text).length} valid email(s) detected
                </p>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setModal(null)} className="btn btn-secondary">
                Cancel
              </button>
              <button disabled={busy} className="btn btn-primary">
                {busy ? "Importing…" : "Import"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {modal === "newList" && (
        <Modal title="New list" sub="Group contacts for targeted campaigns." onClose={() => setModal(null)}>
          <form onSubmit={createList} className="space-y-3.5">
            <div>
              <label className="label">List name *</label>
              <input
                className="input"
                placeholder="e.g. Newsletter Subscribers"
                value={newList.name}
                onChange={(e) => setNewList({ ...newList, name: e.target.value })}
                required
                autoFocus
              />
            </div>
            <div>
              <label className="label">Description</label>
              <input
                className="input"
                placeholder="Who is on this list?"
                value={newList.description}
                onChange={(e) => setNewList({ ...newList, description: e.target.value })}
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setModal(null)} className="btn btn-secondary">
                Cancel
              </button>
              <button disabled={busy} className="btn btn-primary">
                {busy ? "Creating…" : "Create list"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
