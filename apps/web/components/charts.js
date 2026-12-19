"use client";

import { useEffect, useId, useRef, useState } from "react";
import { formatNumber, formatDate } from "@/lib/util";

/* ------------------------------------------------------------------ */
/* shared path helpers                                                 */
/* ------------------------------------------------------------------ */

function linePath(pts) {
  if (!pts.length) return "";
  let d = `M ${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const cx = (x0 + x1) / 2;
    d += ` C ${cx.toFixed(2)} ${y0.toFixed(2)}, ${cx.toFixed(2)} ${y1.toFixed(2)}, ${x1.toFixed(
      2
    )} ${y1.toFixed(2)}`;
  }
  return d;
}

function niceCeil(v) {
  if (v <= 0) return 10;
  const mag = Math.pow(10, Math.floor(Math.log10(v)));
  const norm = v / mag;
  const step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
  return step * mag;
}

/* ------------------------------------------------------------------ */
/* Sparkline — tiny trend line for KPI cards                           */
/* ------------------------------------------------------------------ */

export function Sparkline({ data = [], color, height = 40, className = "" }) {
  const gid = useId().replace(/:/g, "");
  if (!Array.isArray(data) || data.length < 2) return null;
  const w = 140;
  const h = height;
  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;
  const pts = data.map((v, i) => [
    (i / (data.length - 1)) * w,
    h - 3 - ((v - min) / range) * (h - 8),
  ]);
  const d = linePath(pts);
  const area = `${d} L ${w} ${h} L 0 ${h} Z`;
  const stroke = color || "var(--color-brand)";
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      className={className}
      style={{ width: "100%", height }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`sp-${gid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#sp-${gid})`} />
      <path
        d={d}
        fill="none"
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* PerformanceChart — main campaign chart with hover tooltip           */
/* ------------------------------------------------------------------ */

const CHART_SERIES = [
  { key: "sent", label: "Sent", color: "#6366f1" },
  { key: "opened", label: "Opens", color: "#e93bf5" },
  { key: "clicked", label: "Clicks", color: "var(--color-warning)" },
];

export function PerformanceChart({ data = [], rangeLabel = "Last 14 days" }) {
  const wrapRef = useRef(null);
  const [w, setW] = useState(760);
  const [hover, setHover] = useState(null);
  const [hidden, setHidden] = useState(() => new Set());

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      setW(Math.max(320, entries[0].contentRect.width));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = data.length;
  const h = 300;
  const pad = { l: 10, r: 46, t: 18, b: 30 };
  const innerW = Math.max(10, w - pad.l - pad.r);
  const innerH = h - pad.t - pad.b;

  const visible = CHART_SERIES.filter((s) => !hidden.has(s.key));
  const maxVal = niceCeil(
    Math.max(
      1,
      ...data.flatMap((d) => visible.map((s) => d[s.key] || 0))
    )
  );

  const xAt = (i) => pad.l + (n <= 1 ? 0 : (i / (n - 1)) * innerW);
  const yAt = (v) => pad.t + innerH - (v / maxVal) * innerH;

  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const labelEvery = Math.max(1, Math.ceil(n / 7));

  const toggle = (key) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else if (CHART_SERIES.length - next.size > 1) next.add(key);
      return next;
    });

  function onMove(e) {
    if (!n) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const step = n > 1 ? innerW / (n - 1) : 0;
    const idx = Math.max(0, Math.min(n - 1, Math.round((mx - pad.l) / (step || 1))));
    setHover(idx);
  }

  const hoverX = hover != null ? xAt(hover) : 0;
  const tooltipLeft = Math.min(Math.max(hoverX, 90), w - 90);

  return (
    <div ref={wrapRef} className="relative w-full select-none">
      {/* legend */}
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1.5">
        {CHART_SERIES.map((s) => (
          <button
            key={s.key}
            onClick={() => toggle(s.key)}
            className={`flex items-center gap-1.5 text-xs font-semibold transition-opacity ${
              hidden.has(s.key) ? "opacity-35" : "opacity-100"
            }`}
            style={{ color: "var(--color-ink-soft)" }}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ background: s.color }}
            />
            {s.label}
          </button>
        ))}
        <span className="ml-auto rounded-full bg-[var(--color-hover)] px-2.5 py-1 text-[11px] font-bold text-muted">
          {rangeLabel}
        </span>
      </div>

      <svg
        width={w}
        height={h}
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
        style={{ display: "block", overflow: "visible" }}
      >
        <defs>
          {CHART_SERIES.map((s) => (
            <linearGradient
              key={s.key}
              id={`fill-${s.key}`}
              x1="0"
              y1="0"
              x2="0"
              y2="1"
            >
              <stop offset="0%" stopColor={s.color} stopOpacity="0.22" />
              <stop offset="100%" stopColor={s.color} stopOpacity="0.01" />
            </linearGradient>
          ))}
        </defs>

        {/* grid + y labels */}
        {ticks.map((t) => {
          const y = pad.t + innerH - t * innerH;
          return (
            <g key={t}>
              <line
                x1={pad.l}
                x2={w - pad.r + 6}
                y1={y}
                y2={y}
                stroke="var(--color-line)"
                strokeDasharray={t === 0 ? "0" : "3 5"}
              />
              <text
                x={w - pad.r + 12}
                y={y + 3.5}
                fontSize="10.5"
                fill="var(--color-muted)"
                fontWeight="600"
              >
                {formatNumber(Math.round(maxVal * t))}
              </text>
            </g>
          );
        })}

        {/* x labels */}
        {data.map((d, i) =>
          i % labelEvery === 0 || i === n - 1 ? (
            <text
              key={d.date}
              x={xAt(i)}
              y={h - 8}
              fontSize="10.5"
              fill="var(--color-muted)"
              fontWeight="600"
              textAnchor={
                i === 0 ? "start" : i === n - 1 ? "end" : "middle"
              }
            >
              {formatDate(d.date)}
            </text>
          ) : null
        )}

        {/* series */}
        {CHART_SERIES.map((s) => {
          if (hidden.has(s.key) || !n) return null;
          const pts = data.map((d, i) => [xAt(i), yAt(d[s.key] || 0)]);
          const d = linePath(pts);
          const area = `${d} L ${xAt(n - 1)} ${pad.t + innerH} L ${xAt(0)} ${
            pad.t + innerH
          } Z`;
          return (
            <g key={s.key}>
              <path d={area} fill={`url(#fill-${s.key})`} />
              <path
                d={d}
                fill="none"
                stroke={s.color}
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          );
        })}

        {/* hover crosshair */}
        {hover != null && n > 0 && (
          <g>
            <line
              x1={hoverX}
              x2={hoverX}
              y1={pad.t}
              y2={pad.t + innerH}
              stroke="var(--color-ink)"
              strokeOpacity="0.25"
              strokeDasharray="3 4"
            />
            {visible.map((s) => (
              <circle
                key={s.key}
                cx={hoverX}
                cy={yAt(data[hover][s.key] || 0)}
                r="4"
                fill="#fff"
                stroke={s.color}
                strokeWidth="2.5"
              />
            ))}
          </g>
        )}
      </svg>

      {/* tooltip */}
      {hover != null && data[hover] && (
        <div
          className="pointer-events-none absolute top-1 z-10 -translate-x-1/2 rounded-xl border border-line bg-surface px-3.5 py-2.5 shadow-xl"
          style={{ left: tooltipLeft }}
        >
          <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-muted">
            {formatDate(data[hover].date, {
              weekday: "short",
              month: "short",
              day: "numeric",
            })}
          </p>
          {visible.map((s) => (
            <div
              key={s.key}
              className="flex items-center gap-2 text-xs font-semibold"
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ background: s.color }}
              />
              <span className="text-ink-soft">{s.label}</span>
              <span className="ml-auto pl-4 tabular-nums text-ink">
                {formatNumber(data[hover][s.key] || 0)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Gauge — reputation score                                            */
/* ------------------------------------------------------------------ */

export function Gauge({ value = 0, caption = "", size = 210 }) {
  const gid = useId().replace(/:/g, "");
  const pct = Math.max(0, Math.min(100, value)) / 100;
  const r = 78;
  const cx = 100;
  const cy = 100;
  const arcLen = Math.PI * r;

  return (
    <svg viewBox="0 0 200 128" style={{ width: size, maxWidth: "100%" }}>
      <defs>
        <linearGradient id={`g-${gid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="var(--color-brand-from)" />
          <stop offset="100%" stopColor="var(--color-brand-to)" />
        </linearGradient>
      </defs>
      <path
        d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
        fill="none"
        stroke="var(--color-hover)"
        strokeWidth="14"
        strokeLinecap="round"
      />
      <path
        d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
        fill="none"
        stroke={`url(#g-${gid})`}
        strokeWidth="14"
        strokeLinecap="round"
        strokeDasharray={`${(pct * arcLen).toFixed(1)} ${arcLen.toFixed(1)}`}
      />
      <text
        x={cx}
        y={cy - 12}
        textAnchor="middle"
        fontSize="34"
        fontWeight="800"
        fill="var(--color-ink)"
        letterSpacing="-1"
      >
        {Math.round(value)}
      </text>
      <text
        x={cx}
        y={cy + 12}
        textAnchor="middle"
        fontSize="12.5"
        fontWeight="700"
        fill="var(--color-brand)"
      >
        {caption}
      </text>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Donut — breakdowns (email clients, devices…)                        */
/* ------------------------------------------------------------------ */

export function Donut({ segments = [], size = 150, thickness = 17, centerValue, centerLabel }) {
  const total = segments.reduce((s, x) => s + x.value, 0) || 1;
  const r = (size - thickness) / 2;
  const c = size / 2;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="flex items-center gap-5">
      <svg width={size} height={size} className="flex-none -rotate-90">
        <circle
          cx={c}
          cy={c}
          r={r}
          fill="none"
          stroke="var(--color-hover)"
          strokeWidth={thickness}
        />
        {segments.map((s) => {
          const len = (s.value / total) * circ;
          const el = (
            <circle
              key={s.label}
              cx={c}
              cy={c}
              r={r}
              fill="none"
              stroke={s.color}
              strokeWidth={thickness}
              strokeDasharray={`${Math.max(0, len - 2)} ${circ - Math.max(0, len - 2)}`}
              strokeDashoffset={-offset}
              strokeLinecap="butt"
            />
          );
          offset += len;
          return el;
        })}
      </svg>
      <div className="min-w-0">
        <p className="text-2xl font-bold tracking-tight">{centerValue}</p>
        <p className="mb-2 text-xs font-semibold text-muted">{centerLabel}</p>
        <ul className="space-y-1.5">
          {segments.map((s) => (
            <li key={s.label} className="flex items-center gap-2 text-xs">
              <span
                className="h-2.5 w-2.5 flex-none rounded-full"
                style={{ background: s.color }}
              />
              <span className="font-semibold text-ink-soft">{s.label}</span>
              <span className="ml-auto font-bold tabular-nums text-ink">
                {Math.round((s.value / total) * 100)}%
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Bars — horizontal ranked bars                                        */
/* ------------------------------------------------------------------ */

export function Bars({ items = [], suffix = "" }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="space-y-3.5">
      {items.map((it, idx) => (
        <li key={it.label}>
          <div className="mb-1.5 flex items-baseline gap-2 text-xs">
            <span className="font-semibold text-ink-soft">{it.label}</span>
            <span className="ml-auto font-bold tabular-nums text-ink">
              {it.display ?? `${it.value}${suffix}`}
            </span>
          </div>
          <div className="progress-track">
            <div
              className="progress-fill"
              style={{
                width: `${Math.max(4, (it.value / max) * 100)}%`,
                opacity: 1 - idx * 0.08,
                background: it.color,
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
