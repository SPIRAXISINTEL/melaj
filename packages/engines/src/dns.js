/* DNS engine — SPF / DKIM / DMARC / BIMI / MX + DNSBL lookups.
   Always real (Node dns), never throws: every lookup degrades to {found:false}. */

import dns from "dns/promises";

const DKIM_SELECTORS = ["melaj", "google", "selector1", "selector2", "k1", "default", "s1", "s2", "mail"];

async function txt(name) {
  try {
    const recs = (await dns.resolveTxt(name)) || [];
    return recs.map((chunks) => (Array.isArray(chunks) ? chunks.join("") : chunks));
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
    dns.resolveMx(d).catch(() => []),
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
        await timeout(dns.resolve4(`${reversed}.${zone}`), 2500);
        dnsbl.listed = true;
        dnsbl.hits.push(zone);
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
