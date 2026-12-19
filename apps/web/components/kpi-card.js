import { Sparkline } from "./charts";

export default function KpiCard({
  title,
  value,
  hint,
  delta,
  series = [],
  seriesColor,
  icon,
}) {
  return (
    <div className="card card-pad">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-muted">
            {title}
          </p>
          <p className="mt-2 text-[27px] font-bold leading-none tracking-tight tabular-nums text-ink">
            {value}
          </p>
        </div>
        {icon && (
          <span
            className="flex h-9 w-9 flex-none items-center justify-center rounded-xl"
            style={{
              background:
                "color-mix(in srgb, var(--color-brand) 11%, var(--color-surface))",
              color: "var(--color-brand)",
            }}
          >
            {icon}
          </span>
        )}
      </div>
      <div className="mt-3 flex items-end justify-between gap-3">
        <div className="min-w-0">
          {delta && (
            <span
              className={`badge badge-plain ${
                delta.up ? "badge-green" : "badge-red"
              }`}
            >
              {delta.up ? "▲" : "▼"} {delta.value.toFixed(1)}%
            </span>
          )}
          {hint && (
            <p className="mt-1.5 truncate text-xs text-muted">{hint}</p>
          )}
        </div>
        <div className="h-10 w-24 flex-none opacity-90">
          <Sparkline data={series} color={seriesColor} height={40} />
        </div>
      </div>
    </div>
  );
}
