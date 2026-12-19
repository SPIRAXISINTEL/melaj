"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

export default function TemplatesGrid({ templates }) {
  const [cat, setCat] = useState("All");
  const cats = useMemo(
    () => ["All", ...new Set(templates.map((t) => t.category))],
    [templates]
  );
  const rows = cat === "All" ? templates : templates.filter((t) => t.category === cat);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-1.5">
        {cats.map((c) => (
          <button
            key={c}
            onClick={() => setCat(c)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
              cat === c ? "text-white shadow-md" : "border border-line bg-surface text-ink-soft hover:border-[var(--color-line-strong)]"
            }`}
            style={
              cat === c
                ? {
                    background:
                      "linear-gradient(115deg, var(--color-brand-from), var(--color-brand-to))",
                  }
                : undefined
            }
          >
            {c}
          </button>
        ))}
      </div>

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((t) => (
          <article key={t.id} className="card group overflow-hidden">
            {/* live preview */}
            <div className="relative h-[210px] overflow-hidden border-b border-line bg-[var(--color-hover)]">
              <div
                className="absolute inset-0 transition duration-300 group-hover:scale-[1.015]"
                aria-hidden="true"
              >
                <iframe
                  title={`${t.name} preview`}
                  srcDoc={t.body}
                  sandbox=""
                  tabIndex={-1}
                  className="pointer-events-none border-0"
                  style={{
                    width: "185%",
                    height: "420px",
                    transform: "scale(0.54)",
                    transformOrigin: "top left",
                  }}
                />
              </div>
              <span
                className="absolute left-3 top-3 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white shadow"
                style={{ background: t.accent }}
              >
                {t.category}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 px-4 py-3.5">
              <div className="min-w-0">
                <h2 className="truncate text-sm font-bold text-ink">{t.name}</h2>
                <p className="truncate text-xs text-muted">{t.from}</p>
              </div>
              <Link
                href={`/campaigns/new?template=${t.id}`}
                className="btn btn-secondary flex-none !px-3.5 !py-2 !text-xs"
              >
                Use
              </Link>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
