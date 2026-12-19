/* Deliverability report — HappyDeliver model:
   weighted factors → 0–100 total → A–F grade.
   Factors: dns(20) · authentication(25) · spam(20) · blacklists(10)
            · content(15) · headers(10)
*/

import { checkDns } from "./dns.js";
import { spamScore } from "./spam.js";
import { parseEml, guessPlacement } from "./eml.js";

const REQUIRED_HEADERS = ["from", "to", "date", "subject", "message-id", "mime-version"];

export function gradeFromScore(total) {
  if (total >= 90) return "A";
  if (total >= 80) return "B";
  if (total >= 70) return "C";
  if (total >= 60) return "D";
  return "F";
}

function authFactor(parsed) {
  const a = parsed.auth || {};
  let v = 0;
  const detail = [];
  if (a.spf === "pass") { v += 35; detail.push("SPF pass"); }
  else if (a.spf) { detail.push(`SPF ${a.spf}`); }
  else detail.push("SPF not evaluated");
  if (a.dkim === "pass") { v += 35; detail.push("DKIM pass"); }
  else if (a.dkim) detail.push(`DKIM ${a.dkim}`);
  else detail.push("DKIM not evaluated");
  if (a.dmarc === "pass") { v += 20; detail.push("DMARC pass"); }
  else if (a.dmarc) detail.push(`DMARC ${a.dmarc}`);
  else detail.push("DMARC not evaluated");
  if (a.arc) { v += 10; detail.push(`ARC ${a.arc}`); }
  // no Authentication-Results at all → neutral-ish low
  if (!parsed.authRaw) v = Math.max(v, 30), detail.push("No Authentication-Results header (test via LMTP/inbox)");
  return { value: Math.min(100, v), detail: detail.join(" · ") };
}

function headersFactor(parsed) {
  const present = REQUIRED_HEADERS.filter((h) => parsed.headers[h]);
  const missing = REQUIRED_HEADERS.filter((h) => !parsed.headers[h]);
  let v = (present.length / REQUIRED_HEADERS.length) * 85;
  if (parsed.received.length) v += 15;
  else v += 5; // locally generated test messages have no Received yet
  return {
    value: Math.min(100, Math.round(v)),
    detail: missing.length ? `Missing: ${missing.join(", ")}` : "All required headers present",
  };
}

function contentFactor(parsed, spam) {
  let v = 100;
  const notes = [];
  const links = parsed.links || [];
  const normal = links.filter((l) => l.kind === "normal").length;
  const insecure = links.filter((l) => l.kind === "insecure").length;
  const shorteners = links.filter((l) => l.kind === "shortener").length;
  const tracking = links.filter((l) => l.kind === "tracking").length;

  if (shorteners) { v -= 15 * Math.min(3, shorteners); notes.push(`${shorteners} shortener(s)`); }
  if (insecure) { v -= 5 * Math.min(4, insecure); notes.push(`${insecure} http:// link(s)`); }
  if (!links.length && parsed.html.length > 400) { v -= 10; notes.push("HTML email with no links"); }
  if (tracking) notes.push(`${tracking} tracking link(s)`);
  const contentRules = (spam.rules || []).filter((r) =>
    ["BODY_SPAM_PHRASES", "FREE_MONEY", "URGENCY", "IMAGE_ONLY", "HTML_RATIO", "MANY_LINKS", "SHOUTING", "MONEY_NUM", "SUBJ_SPAM_PHRASE"].includes(r.id)
  );
  for (const r of contentRules) v -= r.points * 6;
  if (contentRules.length) notes.push(`${contentRules.length} content rule(s) hit`);
  if (!parsed.text.trim()) { v -= 10; notes.push("no text/plain part"); }
  if (parsed.listUnsubscribe) v += 5;
  return { value: Math.max(0, Math.min(100, Math.round(v))), detail: notes.join(" · ") || "Content looks balanced" };
}

function blacklistFactor(dnsRes, ip) {
  if (!dnsRes?.dnsbl?.checked) {
    return { value: 75, detail: "Skipped — no sending IP to check against DNSBLs" };
  }
  if (dnsRes.dnsbl.listed) {
    return { value: 0, detail: `Listed on ${dnsRes.dnsbl.hits.join(", ")}` };
  }
  return { value: 100, detail: "Clean on checked DNSBLs" };
}

/**
 * Full HappyDeliver-style analysis of a raw .EML message.
 * @param {string} rawEml
 * @param {{name?:string, ip?:string}} opts
 */
export async function analyzeDeliverability(rawEml, opts = {}) {
  const parsed = parseEml(rawEml);
  const fromDomain =
    /@([a-z0-9.-]+\.[a-z]{2,})/i.exec(parsed.from || parsed.headers.from || "")?.[1] ||
    opts.domain ||
    "";

  const [dnsRes, spam] = await Promise.all([
    fromDomain ? checkDns(fromDomain, { ip: opts.ip }) : null,
    spamScore({
      subject: parsed.subject,
      html: parsed.html,
      text: parsed.text,
      from: parsed.from,
      headers: parsed.headers,
      raw: rawEml,
    }),
  ]);

  const factors = [];
  const push = (id, label, weight, value, detail) => factors.push({ id, label, weight, value, detail });

  push("dns", "DNS & domain", 20,
    dnsRes ? dnsRes.score : 60,
    dnsRes ? (dnsRes.issues.length ? dnsRes.issues.join(" · ") : "SPF, DKIM, DMARC, MX all healthy") : "Sender domain unknown");
  const auth = authFactor(parsed);
  push("authentication", "Authentication", 25, auth.value, auth.detail);
  push("spam", "Spam score", 20,
    Math.max(0, Math.min(100, Math.round((1 - Math.min(10, spam.score) / 10) * 100))),
    `${spam.engine}: ${spam.score}/${spam.required} → ${spam.verdict}`);
  const bl = blacklistFactor(dnsRes, opts.ip);
  push("blacklists", "Blacklists", 10, bl.value, bl.detail);
  const content = contentFactor(parsed, spam);
  push("content", "Content quality", 15, content.value, content.detail);
  const headers = headersFactor(parsed);
  push("headers", "Headers", 10, headers.value, headers.detail);

  const total = Math.round(
    factors.reduce((sum, f) => sum + (f.value * f.weight) / 100, 0) * 10
  ) / 10;
  const grade = gradeFromScore(total);
  const placement = guessPlacement(parsed);

  const summaryParts = factors
    .filter((f) => f.value < 80)
    .map((f) => `${f.label}: ${f.detail || `${f.value}/100`}`);

  return {
    name: opts.name || parsed.subject || "Untitled message",
    grade,
    score: total,
    factors,
    spam: { engine: spam.engine, score: spam.score, required: spam.required, verdict: spam.verdict, rules: spam.rules },
    dns: dnsRes,
    auth: parsed.auth,
    placement,
    headers: {
      from: parsed.from, to: parsed.to, subject: parsed.subject,
      date: parsed.date, messageId: parsed.messageId,
      returnPath: parsed.returnPath, receivedCount: parsed.received.length,
      listUnsubscribe: parsed.listUnsubscribe,
      provider: parsed.provider,
    },
    mime: parsed.mime,
    links: parsed.links,
    attachments: parsed.attachments,
    size: parsed.size,
    summary: summaryParts.length
      ? `Needs attention — ${summaryParts.join("; ")}`
      : "All factors look healthy: authentication passes, content is balanced, headers are complete.",
  };
}
