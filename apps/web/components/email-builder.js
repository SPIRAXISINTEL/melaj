"use client";

import { useEffect, useState } from "react";

/* Drag-and-drop email builder — block-based, zero dependencies.
   Reorder with drag (or the ↑↓ buttons), edit inline, live preview. */

const GRAD = "linear-gradient(135deg,#e93bf5,var(--color-brand) 55%,var(--color-brand-to))";

const PALETTE = [
  { type: "header", label: "Header" },
  { type: "text", label: "Text" },
  { type: "image", label: "Image" },
  { type: "button", label: "Button" },
  { type: "divider", label: "Divider" },
  { type: "footer", label: "Footer" },
];

function newBlock(type) {
  switch (type) {
    case "header":
      return { type, id: uid(), text: "Big headline goes here" };
    case "text":
      return { type, id: uid(), text: "Write your message. Keep it short, personal and useful — readers love that." };
    case "image":
      return { type, id: uid(), src: "https://placehold.co/560x220/17161f/ffffff?text=Your+image", alt: "Image" };
    case "button":
      return { type, id: uid(), text: "Call to action", href: "https://example.com" };
    case "divider":
      return { type, id: uid() };
    case "footer":
      return { type, id: uid(), text: "You are receiving this because you subscribed. Unsubscribe." };
    default:
      return { type: "text", id: uid(), text: "" };
  }
}

let seq = 0;
function uid() {
  return `b${++seq}-${Date.now().toString(36)}`;
}

const DEFAULT_BLOCKS = [
  { ...newBlock("header"), text: "Your December digest ✨" },
  newBlock("text"),
  newBlock("button"),
  newBlock("divider"),
  newBlock("footer"),
];

export function generateHtml(blocks) {
  /* esc: HTML-escape including QUOTES — attribute values (src/href/alt) are
   * wrapped in double quotes, so an unescaped `"` would break out of the
   * attribute (CodeQL: incomplete HTML attribute sanitization). */
  const esc = (s) =>
    String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  /* Only safe URL schemes may reach href/src — blocks javascript:, data:,
   * vbscript: and other XSS vectors even if a quote were ever bypassed. */
  const safeUrl = (u) => {
    const v = String(u || "").trim();
    if (!v) return "#";
    if (/^(https?:|mailto:|tel:)/i.test(v)) return v;
    if (/^[/#]/.test(v) || !/^[a-z][a-z0-9+.-]*:/i.test(v)) return v; // relative / plain
    return "#";
  };

  const body = blocks
    .map((b) => {
      switch (b.type) {
        case "header":
          return `<h1 style="font-size:28px;margin:8px 0 4px;color:var(--color-ink)">${esc(b.text)}</h1>`;
        case "text":
          return `<p style="font-size:15px;line-height:1.65;color:var(--color-ink-soft);margin:10px 0">${esc(b.text)}</p>`;
        case "image":
          return `<img src="${esc(safeUrl(b.src))}" alt="${esc(b.alt)}" width="560" style="display:block;width:100%;max-width:560px;border-radius:12px;margin:14px 0" />`;
        case "button":
          return `<p style="margin:18px 0"><a href="${esc(safeUrl(b.href))}" style="display:inline-block;background:${GRAD};color:#fff;padding:13px 26px;border-radius:999px;text-decoration:none;font-weight:700">${esc(b.text)}</a></p>`;
        case "divider":
          return `<hr style="border:none;border-top:1px solid var(--color-line);margin:20px 0" />`;
        case "footer":
          return `<p style="font-size:12px;color:var(--color-muted);text-align:center;margin-top:24px">${esc(b.text)}</p>`;
        default:
          return "";
      }
    })
    .join("\n");

  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:0 auto;padding:8px">
${body}
</div>`;
}

export default function EmailBuilder({ onChange, initialHtml }) {
  const [blocks, setBlocks] = useState(DEFAULT_BLOCKS);
  const [dragIdx, setDragIdx] = useState(null);
  const [preview, setPreview] = useState("");

  useEffect(() => {
    const html = generateHtml(blocks);
    setPreview(html);
    onChange?.(html);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocks]);

  function update(id, patch) {
    setBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  }
  function add(type) {
    setBlocks((prev) => [...prev, newBlock(type)]);
  }
  function remove(id) {
    setBlocks((prev) => prev.filter((b) => b.id !== id));
  }
  function dup(id) {
    setBlocks((prev) => {
      const i = prev.findIndex((b) => b.id === id);
      if (i < 0) return prev;
      const copy = { ...prev[i], id: uid() };
      return [...prev.slice(0, i + 1), copy, ...prev.slice(i + 1)];
    });
  }
  function move(id, dir) {
    setBlocks((prev) => {
      const i = prev.findIndex((b) => b.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  }
  function onDrop(targetIdx) {
    if (dragIdx === null || dragIdx === targetIdx) return;
    setBlocks((prev) => {
      const next = [...prev];
      const [moved] = next.splice(dragIdx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
    setDragIdx(null);
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[130px_minmax(0,1fr)_240px]">
      {/* palette */}
      <div className="space-y-1.5">
        <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Blocks</p>
        {PALETTE.map((p) => (
          <button
            key={p.type}
            onClick={() => add(p.type)}
            className="w-full rounded-lg border border-line bg-surface px-2.5 py-2 text-left text-xs font-bold text-ink-soft transition hover:border-[var(--color-brand)] hover:text-ink"
          >
            + {p.label}
          </button>
        ))}
      </div>

      {/* block list */}
      <div className="space-y-2">
        <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
          Structure — drag to reorder
        </p>
        {blocks.map((b, i) => (
          <div
            key={b.id}
            draggable
            onDragStart={() => setDragIdx(i)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => onDrop(i)}
            className={`group rounded-xl border bg-surface p-3 transition ${
              dragIdx === i ? "opacity-40" : "border-line hover:border-[var(--color-line-strong)]"
            }`}
          >
            <div className="mb-2 flex items-center gap-2">
              <span
                className="cursor-grab text-muted active:cursor-grabbing"
                title="Drag to reorder"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
                  <circle cx="9" cy="6" r="1.6" />
                  <circle cx="15" cy="6" r="1.6" />
                  <circle cx="9" cy="12" r="1.6" />
                  <circle cx="15" cy="12" r="1.6" />
                  <circle cx="9" cy="18" r="1.6" />
                  <circle cx="15" cy="18" r="1.6" />
                </svg>
              </span>
              <span className="text-[10px] font-black uppercase tracking-wider text-muted">
                {b.type}
              </span>
              <span className="ml-auto flex gap-0.5 opacity-0 transition group-hover:opacity-100">
                <IconBtn label="Up" onClick={() => move(b.id, -1)}>↑</IconBtn>
                <IconBtn label="Down" onClick={() => move(b.id, 1)}>↓</IconBtn>
                <IconBtn label="Duplicate" onClick={() => dup(b.id)}>⧉</IconBtn>
                <IconBtn label="Delete" onClick={() => remove(b.id)} danger>✕</IconBtn>
              </span>
            </div>

            {b.type === "header" && (
              <input
                className="input !py-2 text-sm font-bold"
                value={b.text}
                onChange={(e) => update(b.id, { text: e.target.value })}
                placeholder="Headline"
              />
            )}
            {b.type === "text" && (
              <textarea
                className="textarea !min-h-[70px] !font-sans !text-sm"
                value={b.text}
                onChange={(e) => update(b.id, { text: e.target.value })}
              />
            )}
            {b.type === "image" && (
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  className="input !py-2 text-xs"
                  value={b.src}
                  onChange={(e) => update(b.id, { src: e.target.value })}
                  placeholder="Image URL"
                />
                <input
                  className="input !py-2 text-xs"
                  value={b.alt}
                  onChange={(e) => update(b.id, { alt: e.target.value })}
                  placeholder="Alt text"
                />
              </div>
            )}
            {b.type === "button" && (
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  className="input !py-2 text-xs"
                  value={b.text}
                  onChange={(e) => update(b.id, { text: e.target.value })}
                  placeholder="Button label"
                />
                <input
                  className="input !py-2 text-xs"
                  value={b.href}
                  onChange={(e) => update(b.id, { href: e.target.value })}
                  placeholder="https://…"
                />
              </div>
            )}
            {b.type === "footer" && (
              <input
                className="input !py-2 text-xs"
                value={b.text}
                onChange={(e) => update(b.id, { text: e.target.value })}
              />
            )}
            {b.type === "divider" && (
              <p className="text-xs text-muted">— visual separator —</p>
            )}
          </div>
        ))}
        {blocks.length === 0 && (
          <p className="rounded-xl border border-dashed border-line-strong py-8 text-center text-xs text-muted">
            Empty — add blocks from the left
          </p>
        )}
      </div>

      {/* preview */}
      <div className="lg:sticky lg:top-24 lg:self-start">
        <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-muted">
          Live preview
        </p>
        <div className="h-[380px] overflow-hidden rounded-xl border border-line bg-[var(--color-hover)]">
          <iframe
            title="Email preview"
            srcDoc={preview}
            sandbox=""
            className="pointer-events-none border-0"
            style={{
              width: "200%",
              height: "760px",
              transform: "scale(0.5)",
              transformOrigin: "top left",
            }}
          />
        </div>
      </div>
    </div>
  );
}

function IconBtn({ children, onClick, label, danger }) {
  return (
    <button
      onClick={onClick}
      title={label}
      aria-label={label}
      className={`flex h-6 w-6 items-center justify-center rounded-md text-[11px] font-bold transition ${
        danger
          ? "text-muted hover:bg-[var(--color-fail-bg)] hover:text-[var(--color-danger)]"
          : "text-muted hover:bg-[var(--color-hover)] hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}
