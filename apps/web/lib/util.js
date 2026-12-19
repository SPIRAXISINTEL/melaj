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

/* Parse any timestamp the app produces:
 *   - "YYYY-MM-DD"            → UTC midnight (stats dates)
 *   - "YYYY-MM-DD HH:MM:SS"   → UTC (how the API stores every timestamp)
 *   - ISO with Z/offset       → as-is
 * Formatters then render with timeZone "UTC" so server HTML and browser
 * hydration always agree, and displayed times match what the scheduler uses. */
export function parseStamp(iso) {
  if (!iso) return null;
  const s = String(iso);
  if (s.length === 10) return new Date(s + "T00:00:00Z");
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(s)) {
    const d = new Date(s.slice(0, 19).replace(" ", "T") + "Z");
    return isNaN(d) ? null : d;
  }
  const d = new Date(s);
  return isNaN(d) ? null : d;
}

export function formatDate(iso, opts = { month: "short", day: "numeric" }) {
  const d = parseStamp(iso);
  if (!d) return "—";
  return d.toLocaleDateString("en-US", { ...opts, timeZone: "UTC" });
}

export function formatDateTime(iso) {
  const d = parseStamp(iso);
  if (!d) return "—";
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
}

export function relativeDay(iso) {
  const d = parseStamp(iso);
  if (!d) return "—";
  const now = new Date();
  const startOf = (x) => Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate());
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
/**
 * Email validation — deliberately REGEX-FREE (linear time).
 *
 * CodeQL flags the usual `/^[^\s@]+@[^\s@]+\.[^\s@]+$/` as a *polynomial*
 * regular expression: the quantified classes overlap the literal dots, so a
 * crafted input forces quadratic backtracking. This validator scans the
 * string once instead — same leniency, no ReDoS surface, no dependencies.
 */
export function isValidEmail(v) {
  if (typeof v !== "string") return false;
  const len = v.length;
  if (len < 5 || len > 254) return false; // RFC 5321 line limits

  const at = v.indexOf("@");
  if (at < 1 || at !== v.lastIndexOf("@") || at > 64) return false; // one @, local ≤ 64

  const local = v.slice(0, at);
  const domain = v.slice(at + 1);
  if (domain.length < 3 || domain.length > 253) return false;

  // local part: no whitespace/control chars, no leading/trailing/double dots
  if (/[\s\x00-\x1f\x7f]/.test(local)) return false;
  if (local.startsWith(".") || local.endsWith(".") || local.includes("..")) return false;

  // domain: no edge/double dots, must have a TLD separator
  if (domain.startsWith(".") || domain.endsWith(".") || domain.includes("..")) return false;
  if (!domain.includes(".")) return false;

  // each label: letters (incl. unicode), digits, hyphens — no edge hyphens, ≤ 63
  for (const label of domain.split(".")) {
    if (!label || label.length > 63) return false;
    if (label.startsWith("-") || label.endsWith("-")) return false;
    if (!/^[A-Za-z0-9\p{L}-]+$/u.test(label)) return false;
  }
  return true;
}

export const ACCENTS = {
  orchid: { label: "Orchid", from: "#e93bf5", to: "#4b4bf6", solid: "#7c3af6" },
  fuchsia: { label: "Fuchsia", from: "#f43fb5", to: "#a21caf", solid: "#d926a9" },
  violet: { label: "Violet", from: "#8b5cf6", to: "#4c1d95", solid: "#6d28d9" },
  ocean: { label: "Ocean", from: "#06b6d4", to: "#3b82f6", solid: "#0891b2" },
  ember: { label: "Ember", from: "#f97316", to: "#ef4444", solid: "#ea580c" },
};
