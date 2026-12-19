/* DNS engine — SPF / DKIM / DMARC / BIMI / MX + DNSBL lookups.
 *
 * Portable across runtimes:
 *   1. node:dns        — tried first (fast, local) on Node/Docker
 *   2. DNS-over-HTTPS  — automatic fallback via cloudflare-dns.com; this is the
 *                        ONLY option on Cloudflare Workers (no UDP DNS there),
 *                        and it needs no permissions or config.
 *
 * Never throws: every lookup degrades to [] / {found:false}.
 */

const DOH_URL = "https://cloudflare-dns.com/dns-query";
const DOH_TYPE_NUM = { A: 1, MX: 15, TXT: 16 };

/** node:dns → array of records, or null when unavailable/failed (Workers). */
async function viaNodeDns(type, name) {
  try {
    const mod = await import("dns/promises");
    const dns = mod.default || mod;
    if (type === "TXT") {
      const recs = (await dns.resolveTxt(name)) || [];
      return recs.map((chunks) => (Array.isArray(chunks) ? chunks.join("") : chunks));
    }
    if (type === "MX") return (await dns.resolveMx(name)) || [];
    if (type === "A") return (await dns.resolve4(name)) || [];
    return null;
  } catch {
    return null; // module missing (Workers) or lookup failed → try DoH
  }
}

/** Parse a TXT string from the DoH JSON API: '"part1" "part2"' → concatenated chunks. */
function parseTxtData(data) {
  const s = String(data || "");
  const chunks = s.match(/"([^"]*)"/g);
  if (chunks) return chunks.map((c) => c.slice(1, -1)).join("");
  return s.replace(/"/g, "");
}

/** DNS-over-HTTPS (RFC 8484 via JSON API) → array, or null on transport failure. */
async function viaDoH(type, name) {
  try {
    const res = await fetch(
      `${DOH_URL}?name=${encodeURIComponent(name)}&type=${type}`,
      { headers: { accept: "application/dns-json" } }
    );
    if (!res.ok) return null;
    const json = await res.json();
    if (json.Status !== 0 || !Array.isArray(json.Answer)) return [];
    const answers = json.Answer.filter((a) => a.type === DOH_TYPE_NUM[type]);
    if (type === "TXT") return answers.map((a) => parseTxtData(a.data));
    if (type === "MX") {
      return answers.map((a) => {
        const [prio, host] = String(a.data || "").trim().split(/\s+/);
        return {
          priority: Number(prio) || 0,
          exchange: String(host || "").replace(/\.$/, "").toLowerCase(),
        };
      });
    }
    if (type === "A") return answers.map((a) => String(a.data));
    return [];
  } catch {
    return null;
  }
}

/** Type-aware lookup with node:dns → DoH fallback. Always an array. */
export async function lookup(type, name) {
  const viaNode = await viaNodeDns(type, name);
  if (viaNode !== null) return viaNode;
  const viaProxy = await viaDoH(type, name);
  return viaProxy === null ? [] : viaProxy;
}

export const lookupTxt = (name) => lookup("TXT", name);
export const lookupMx = (name) => lookup("MX", name);
export const lookupA = (name) => lookup("A", name);

const DKIM_SELECTORS = ["melaj", "google", "selector1", "selector2", "k1", "default", "s1", "s2", "mail"];

async function txt(name) {
  try {
    return await lookupTxt(name);
  } catch {
    return [];
  }
}

function parseSpf(record) {
  if (!record) return { found: false };
  const tokens = record.split(/\s+/);
  const all = tokens.find((t) => /^[+~?-]?all$/.test(t));
  return {
    found: true,
    validSyntax: record.startsWith("v=spf1"),
    all: all || null,
    mechanisms: tokens.slice(1).filter((t) => !t.startsWith("v=")),
    permissive: all === "+all",
  };
}

function parseDmarc(record) {
  if (!record) return { found: false };
  const tags = {};
  for (const part of record.split(";")) {
    const [k, v] = part.split("=").map((s) => s?.trim());
    if (k && v) tags[k] = v;
  }
  return {
    found: true,
    validSyntax: record.startsWith("v=DMARC1"),
    policy: tags.p || null,
    subdomainPolicy: tags.sp || null,
    pct: tags.pct ? Number(tags.pct) : null,
    rua: tags.rua || null,
  };
}

/** SPF + DKIM + DMARC + MX + BIMI for one domain → 0–100 auth score. */
export async function checkDns(domain, opts = {}) {
  const d = String(domain || "").toLowerCase().trim();
  const issues = [];

  const [mxRecs, spfTxts, dmarcTxts, bimiTxts] = await Promise.all([
    lookupMx(d).catch(() => []),
    txt(d),
    txt(`_dmarc.${d}`),
    txt(`default._bimi.${d}`),
  ]);

  const spfRecord = spfTxts.find((t) => t.toLowerCase().startsWith("v=spf1")) || null;
  const spf = parseSpf(spfRecord);
  if (!spf.found) issues.push("SPF record missing");
  else if (!spf.validSyntax) issues.push("SPF record malformed");
  else if (spf.permissive) issues.push("SPF uses +all (accepts forgery)");

  const dmarcRecord = dmarcTxts.find((t) => t.toLowerCase().startsWith("v=dmarc1")) || null;
  const dmarc = parseDmarc(dmarcRecord);
  if (!dmarc.found) issues.push("DMARC record missing");
  else if (dmarc.policy === "none") issues.push("DMARC policy is none (monitor only)");

  /* DKIM — probe common selectors */
  const selectors = opts.selectors || DKIM_SELECTORS;
  const foundSelectors = [];
  await Promise.all(
    selectors.map(async (s) => {
      const recs = await txt(`${s}._domainkey.${d}`);
      if (recs.some((r) => /p=/i.test(r))) foundSelectors.push(s);
    })
  );
  if (!foundSelectors.length) issues.push("No DKIM selector found (publish a public key)");

  const bimi = { found: bimiTxts.some((t) => t.toLowerCase().startsWith("v=bimi1")), record: bimiTxts[0] || null };
  const mxOk = (mxRecs || []).length > 0;
  if (!mxOk) issues.push("No MX records");

  /* optional DNSBL check on a sending IP (HappyDeliver blacklists factor) */
  let dnsbl = { checked: false, listed: null, zones: [] };
  if (opts.ip) {
    const zones = opts.dnsblZones || ["zen.spamhaus.org", "bl.spamcop.net", "b.barracudacentral.org"];
    const reversed = String(opts.ip).split(".").reverse().join(".");
    dnsbl = { checked: true, listed: false, zones, hits: [] };
    for (const zone of zones) {
      try {
        const hit = await timeout(lookupA(`${reversed}.${zone}`), 2500);
        if (hit.length) {
          dnsbl.listed = true;
          dnsbl.hits.push(zone);
        }
      } catch {
        /* not listed (or lookup blocked) */
      }
    }
  }

  let score = 0;
  if (mxOk) score += 15;
  if (spf.found && spf.validSyntax) score += 25;
  if (spf.permissive) score -= 10;
  if (dmarc.found && dmarc.validSyntax) score += 25;
  if (dmarc.policy === "reject" || dmarc.policy === "quarantine") score += 10;
  else if (dmarc.policy === "none") score += 4;
  if (foundSelectors.length) score += 20;
  if (bimi.found) score += 5;
  score = Math.max(0, Math.min(100, score));

  return {
    domain: d,
    score,
    issues,
    mx: { ok: mxOk, records: (mxRecs || []).map((m) => ({ exchange: m.exchange, priority: m.priority })) },
    spf: { ...spf, record: spfRecord },
    dkim: { selectors: foundSelectors, checked: selectors },
    dmarc: { ...dmarc, record: dmarcRecord },
    bimi,
    dnsbl,
  };
}

function timeout(promise, ms) {
  let t;
  return Promise.race([
    promise,
    new Promise((_, rej) => {
      t = setTimeout(() => rej(new Error("timeout")), ms);
    }),
  ]).finally(() => clearTimeout(t));
}
