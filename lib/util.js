export function formatNumber(n) {
  const v = Number(n) || 0;
  if (v >= 1000000) return (v / 1000000).toFixed(1).replace(/\.0$/, "") + "M";
  if (v >= 10000) return (v / 1000).toFixed(1).replace(/\.0$/, "") + "k";
  return v.toLocaleString("en-US");
}

export function formatFull(n) {
  return (Number(n) || 0).toLocaleString("en-US");
}

export function pct(part, whole) {
  if (!whole) return "0%";
  return ((100 * part) / whole).toFixed(1) + "%";
}

export function formatDate(iso, opts = { month: "short", day: "numeric" }) {
  if (!iso) return "—";
  const d = new Date(iso.length === 10 ? iso + "T00:00:00" : iso);
  return d.toLocaleDateString("en-US", opts);
}

export function formatDateTime(iso) {
  if (!iso) return "—";
  const d = new Date(iso.length === 10 ? iso + "T00:00:00" : iso);
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function relativeDay(iso) {
  if (!iso) return "—";
  const d = new Date(iso.length === 10 ? iso + "T00:00:00" : iso);
  const now = new Date();
  const startOf = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((startOf(d) - startOf(now)) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  if (diff > 1 && diff < 7) return `In ${diff} days`;
  if (diff < -1 && diff > -7) return `${-diff} days ago`;
  return formatDate(iso);
}

export function delta(current, previous) {
  if (!previous) return { value: 0, up: true };
  const value = ((current - previous) / previous) * 100;
  return { value: Math.abs(value), up: value >= 0 };
}

/* accent presets derived from the Melaj logo gradient */
export const ACCENTS = {
  orchid: { label: "Orchid", from: "#e93bf5", to: "#4b4bf6", solid: "#7c3af6" },
  fuchsia: { label: "Fuchsia", from: "#f43fb5", to: "#a21caf", solid: "#d926a9" },
  violet: { label: "Violet", from: "#8b5cf6", to: "#4c1d95", solid: "#6d28d9" },
  ocean: { label: "Ocean", from: "#06b6d4", to: "#3b82f6", solid: "#0891b2" },
  ember: { label: "Ember", from: "#f97316", to: "#ef4444", solid: "#ea580c" },
};
