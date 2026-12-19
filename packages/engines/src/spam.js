/* Spam scoring — Rspamd → SpamAssassin → heuristic (auto-fallback).
 *
 *   SPAM_ENGINE=auto|rspamd|spamassassin|heuristic   (default auto)
 *   RSPAMD_URL=http://localhost:11334                → POST /checkv2
 *   SPAMASSASSIN_URL=http://localhost:783            → spamd protocol (TCP)
 *
 * Heuristic engine mirrors SpamAssassin-style rules so the platform is fully
 * functional with zero services: score ≥ 5.0 = spam (same convention as SA).
 */

const SPAM_PHRASES = [
  "act now", "free money", "winner", "you have been selected", "click here now",
  "100% free", "limited time", "no obligation", "risk-free", "guarantee",
  "make money fast", "earn extra cash", "double your", "congratulations you",
  "claim your prize", "urgent response", "once in a lifetime", "credit card debt",
  "lose weight", "viagra", "pharmacy", "crypto giveaway", "investment opportunity",
  "wire transfer", "bank account", "verify your account", "unbelievable",
  "cheap meds", "drop shipping", "work from home", "extra income",
];

const HEURISTIC_RULES = [
  { id: "SUBJ_ALL_CAPS", points: 1.5, test: (c) => c.subject && c.subject.length > 6 && c.subject === c.subject.toUpperCase() && /[A-Z]/.test(c.subject), desc: "Subject is ALL CAPS" },
  { id: "SUBJ_EXCLAMATION", points: 0.8, test: (c) => /!{2,}/.test(c.subject || ""), desc: "Multiple !! in subject" },
  { id: "SUBJ_SPAM_PHRASE", points: 1.2, test: (c) => SPAM_PHRASES.some((p) => (c.subject || "").toLowerCase().includes(p)), desc: "Spammy phrase in subject" },
  { id: "BODY_SPAM_PHRASES", points: 1.6, test: (c) => (c.text.match(new RegExp(`(${SPAM_PHRASES.join("|")})`, "gi")) || []).length >= 2, desc: "Multiple spam phrases in body" },
  { id: "FREE_MONEY", points: 1.2, test: (c) => /\b(100|50)%\s*free\b|\$\$\$|free cash/i.test(c.text), desc: "Money/free bait" },
  { id: "URGENCY", points: 0.7, test: (c) => /\b(urgent|immediate action|last chance|expires? (today|tonight))\b/i.test(c.text), desc: "Urgency language" },
  { id: "IMAGE_ONLY", points: 1.4, test: (c) => (c.html.match(/<img/gi) || []).length >= 2 && c.text.replace(/\s/g, "").length < 120, desc: "Almost image-only email" },
  { id: "HTML_RATIO", points: 1.0, test: (c) => c.html.length > 400 && c.html.length / Math.max(1, c.text.length) > 25, desc: "Very high HTML/text ratio" },
  { id: "MANY_LINKS", points: 0.9, test: (c) => (c.html.match(/href=/gi) || []).length > 15, desc: "15+ links" },
  { id: "SHORTENER", points: 1.1, test: (c) => /bit\.ly|tinyurl|t\.co\/|goo\.gl|rb\.gy|cutt\.ly/i.test(c.html), desc: "URL shortener present" },
  { id: "NO_UNSUB", points: 0.6, test: (c) => c.html.length > 600 && !/unsubscribe|list-unsubscribe|opt[- ]?out/i.test(c.html + (c.headers["list-unsubscribe"] || "")), desc: "No unsubscribe link in a marketing-length email" },
  { id: "SHOUTING", points: 0.8, test: (c) => (c.text.match(/\b[A-Z]{4,}\b/g) || []).length > 6, desc: "Excessive SHOUTING words" },
  { id: "HTML_COMMENT", points: 0.4, test: (c) => (c.html.match(/<!--/g) || []).length > 25, desc: "Lots of hidden HTML comments" },
  { id: "MONEY_NUM", points: 0.7, test: (c) => /\$\s?\d[\d,]{2,}|\b\d+%\s*(off|discount)\b/i.test(c.text), desc: "Cash amounts / big discounts" },
  { id: "SUSPICIOUS_TLD", points: 1.0, test: (c) => /\.(top|xyz|win|loan|work|click|gq|cf|tk)(\s|"|'|<|$)/i.test((c.from || "") + " " + (c.headers["return-path"] || "")), desc: "Suspicious TLD in sender" },
  { id: "EMPTY_SUBJECT", points: 0.5, test: (c) => !c.subject || !c.subject.trim(), desc: "Empty subject" },
];

function heuristicScore({ subject = "", html = "", text = "", headers = {}, from = "" }) {
  const ctx = {
    subject: String(subject),
    html: String(html || ""),
    text: String(text || text || ""),
    headers,
    from: String(from || headers.from || ""),
  };
  const rules = [];
  let score = 0;
  for (const r of HEURISTIC_RULES) {
    let hit = false;
    try {
      hit = r.test(ctx);
    } catch {
      hit = false;
    }
    if (hit) {
      rules.push({ id: r.id, points: r.points, description: r.desc });
      score += r.points;
    }
  }
  return { engine: "heuristic", score: Math.round(score * 10) / 10, rules };
}

async function rspamdScore(raw, subject) {
  const base = (process.env.RSPAMD_URL || "").replace(/\/$/, "");
  if (!base) return null;
  const res = await fetch(`${base}/checkv2`, {
    method: "POST",
    headers: {
      "Content-Type": "message/rfc822",
      "Subject": encodeURIComponent(subject || ""),
    },
    body: raw,
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`rspamd HTTP ${res.status}`);
  const data = await res.json();
  return {
    engine: "rspamd",
    score: Number(data.score || 0),
    required: Number(data.required_score || 5),
    action: data.action || "no action",
    rules: (data.urls || []).map((u) => ({ id: "RSPAMD_URL", points: 0, description: u.url })),
  };
}

async function spamassassinScore(raw) {
  const url = process.env.SPAMASSASSIN_URL || "";
  if (!url) return null;
  const { default: net } = await import("net");
  const u = new URL(url.includes("://") ? url : `http://${url}`);
  const port = Number(u.port || 783);
  const host = u.hostname;

  return new Promise((resolve, reject) => {
    let sock;
    try {
      sock = net.connect({ host, port });
    } catch (e) {
      reject(e); // no sockets on this runtime (Workers) → caller falls back
      return;
    }
    let buf = "";
    const timer = setTimeout(() => {
      sock.destroy();
      reject(new Error("spamd timeout"));
    }, 8000);
    sock.on("connect", () => {
      const body = Buffer.from(raw, "utf8");
      sock.write(`REPORT SPAMC 1.0\r\nContent-length: ${body.length}\r\n\r\n`);
      sock.write(body);
    });
    sock.on("data", (d) => (buf += d.toString("utf8")));
    sock.on("close", () => {
      clearTimeout(timer);
      const m = buf.match(/Score:\s*([-\d.]+)\s*\/\s*([\d.]+)/);
      if (!m) return reject(new Error("bad spamd response"));
      const rules = [...buf.matchAll(/^\s*([-\d.]+)\s+(\S+)\s*(.*)$/gm)].slice(0, 30).map((r) => ({
        id: r[2],
        points: Math.abs(Number(r[1])),
        description: r[3] || r[2],
      }));
      resolve({ engine: "spamassassin", score: Number(m[1]), required: Number(m[2]), rules });
    });
    sock.on("error", reject);
  });
}

function composeRaw({ subject, html, text, from, to }) {
  return [
    `From: ${from || "Melaj <news@melaj.app>"}`,
    `To: ${to || "seed@example.com"}`,
    `Subject: ${subject || "(no subject)"}`,
    `Date: ${new Date().toUTCString()}`,
    `MIME-Version: 1.0`,
    `Content-Type: text/html; charset=utf-8`,
    "",
    html || `<html><body><p>${text || ""}</p></body></html>`,
  ].join("\r\n");
}

/* Plain-text fallback: campaign callers only have HTML (text: ""), but the
   heuristic rules match against c.text — derive it so content scoring works. */
function htmlToText(html) {
  return String(html)
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

/** Score one message. Never throws; always returns {engine, score, verdict, rules}. */
export async function spamScore(msg = {}) {
  const wanted = (process.env.SPAM_ENGINE || "auto").toLowerCase();
  // fill in plain text from HTML when the caller only has markup
  if (!msg.text && msg.html && !msg.raw) {
    msg = { ...msg, text: htmlToText(msg.html) };
  }
  const raw = msg.raw || composeRaw(msg);
  const required = 5.0;
  let result = null;

  const tryRspamd = wanted === "auto" || wanted === "rspamd";
  const trySa = wanted === "auto" || wanted === "spamassassin";

  if (tryRspamd && process.env.RSPAMD_URL) {
    try {
      result = await rspamdScore(raw, msg.subject);
    } catch {
      result = null;
    }
  }
  if (!result && trySa && process.env.SPAMASSASSIN_URL) {
    try {
      result = await spamassassinScore(raw);
    } catch {
      result = null;
    }
  }
  if (!result) {
    if (wanted === "rspamd" || wanted === "spamassassin") {
      // explicit engine requested but unreachable — degrade to heuristic
    }
    result = heuristicScore(msg);
  }

  const score = Math.round((result.score || 0) * 10) / 10;
  const limit = result.required || required;
  const verdict = score >= limit ? "spam" : score >= limit * 0.6 ? "suspicious" : "clean";

  return {
    engine: result.engine,
    score,
    required: limit,
    verdict,
    action: result.action,
    rules: result.rules || [],
  };
}

export { heuristicScore };
