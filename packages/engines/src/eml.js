/* EML analyzer — parse .EML files: headers, MIME tree, links, auth results.
   Pure JS, zero dependencies, tolerant of malformed messages. */

import { SHORTENERS, TRACKING_HOST_HINTS } from "./lists.js";

/* ---------- header helpers ---------- */

function unfold(rawHeaders) {
  return rawHeaders.replace(/\r?\n[ \t]/g, " ");
}

function decodeMimeWords(s = "") {
  return s
    .replace(/\?=\s*=\?/g, "?==?") // join adjacent encoded words
    .replace(/=\?([^?]+)\?([BQbq])\?([^?]*)\?=/g, (_, charset, enc, payload) => {
      try {
        if (enc.toUpperCase() === "B") {
          return Buffer.from(payload, "base64").toString(charset.toLowerCase().includes("utf") ? "utf8" : "latin1");
        }
        const q = payload.replace(/_/g, " ").replace(/=([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
        return Buffer.from(q, "binary").toString(charset.toLowerCase().includes("utf") ? "utf8" : "latin1");
      } catch {
        return payload;
      }
    });
}

function parseHeaders(block) {
  const headers = {};
  const unfolded = unfold(block);
  for (const line of unfolded.split(/\r?\n/)) {
    const idx = line.indexOf(":");
    if (idx < 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();
    if (key in headers) {
      headers[key] = Array.isArray(headers[key]) ? [...headers[key], value] : [headers[key], value];
    } else {
      headers[key] = value;
    }
  }
  return headers;
}

function headerList(v) {
  if (!v) return [];
  return Array.isArray(v) ? v : [v];
}

/* ---------- MIME ---------- */

function parseContentType(value = "") {
  const [type, ...params] = value.split(";");
  const out = { type: type.trim().toLowerCase(), params: {} };
  for (const p of params) {
    const [k, v] = p.split("=");
    if (k && v) out.params[k.trim().toLowerCase()] = v.trim().replace(/^"|"$/g, "");
  }
  return out;
}

function walkMime(raw, depth = 0) {
  const node = { parts: [], headers: {}, body: "" };
  if (depth > 6) return node;

  const split = raw.search(/\r?\n\r?\n/);
  if (split < 0) {
    node.body = raw;
    return node;
  }
  const headEnd = raw.slice(0, split).match(/\r?\n\r?\n/)?.index ?? split;
  node.headers = parseHeaders(raw.slice(0, headEnd));
  let body = raw.slice(headEnd).replace(/^\r?\n\r?\n/, "");

  const ct = parseContentType(node.headers["content-type"] || "text/plain");
  node.contentType = ct.type;
  node.disposition = (node.headers["content-disposition"] || "").toLowerCase();

  if (ct.type === "multipart/alternative" || ct.type === "multipart/mixed" || ct.type === "multipart/related" || ct.type === "multipart/report") {
    const boundary = ct.params.boundary;
    if (boundary) {
      const pieces = body.split(`--${boundary}`);
      for (const piece of pieces.slice(1)) {
        const trimmed = piece.replace(/^\r?\n/, "");
        if (trimmed.startsWith("--")) break;
        node.parts.push(walkMime(trimmed, depth + 1));
      }
      node.body = "";
      return node;
    }
  }
  node.body = body;
  return node;
}

function collectMime(node, acc = { text: "", html: "", attachments: [], tree: [] }) {
  const isAttach = /attachment/.test(node.disposition || "");
  if (node.contentType === "text/plain" && !isAttach) acc.text += node.body || "";
  else if (node.contentType === "text/html" && !isAttach) acc.html += node.body || "";
  else if (isAttach || (node.contentType && !node.contentType.startsWith("multipart") && !node.contentType.startsWith("text/"))) {
    const fn = /filename="?([^";]+)"?/i.exec(node.headers["content-disposition"] || "")?.[1];
    acc.attachments.push({
      filename: fn || "unnamed",
      contentType: node.contentType || "application/octet-stream",
      size: (node.body || "").length,
    });
  }
  if (node.parts?.length) {
    acc.tree.push({
      contentType: node.contentType,
      children: node.parts.map((p) => p.contentType),
    });
    for (const p of node.parts) collectMime(p, acc);
  } else if (node.contentType) {
    acc.tree.push({ contentType: node.contentType, children: [] });
  }
  return acc;
}

/* ---------- links ---------- */

function classifyLink(url) {
  let host = "";
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return { url, host: "", kind: "invalid" };
  }
  if (SHORTENERS.has(host)) return { url, host, kind: "shortener" };
  if (/unsubscribe|opt-out|optout|list-unsubscribe/i.test(url)) return { url, host, kind: "unsubscribe" };
  if (TRACKING_HOST_HINTS.some((h) => host.includes(h))) return { url, host, kind: "tracking" };
  if (/\.(png|jpe?g|gif|webp|svg)(\?|$)/i.test(url)) return { url, host, kind: "image" };
  if (!/^https:/i.test(url)) return { url, host, kind: "insecure" };
  return { url, host, kind: "normal" };
}

function extractLinks(html) {
  const urls = new Set();
  const re = /(?:href|src)\s*=\s*["']([^"']+)["']/gi;
  let m;
  while ((m = re.exec(html))) {
    const u = m[1].trim();
    if (/^(https?:|\/\/)/i.test(u)) urls.add(u);
  }
  return [...urls].map(classifyLink);
}

/* ---------- auth results ---------- */

function parseAuthResults(value = "") {
  const out = { spf: null, dkim: null, dmarc: null, arc: null, bimi: null, raw: value };
  const grab = (key) =>
    new RegExp(`(?:^|[\\s;])${key}=([a-z0-9-]+)`, "i").exec(value)?.[1]?.toLowerCase() || null;
  out.spf = grab("spf");
  out.dkim = grab("dkim");
  out.dmarc = grab("dmarc");
  out.arc = grab("arc");
  out.bimi = grab("bimi");
  out.headerFrom = /header\.from=([^;\s]+)/i.exec(value)?.[1] || null;
  return out;
}

/**
 * Parse a raw .EML message.
 * @returns {{headers, subject, from, to, date, messageId, auth, received, text, html, mime, links, attachments, size}}
 */
export function parseEml(rawInput) {
  const raw = String(rawInput || "").replace(/\r\n/g, "\n");
  const sep = raw.search(/\n\n/);
  const headerBlock = sep >= 0 ? raw.slice(0, sep) : raw;
  const body = sep >= 0 ? raw.slice(sep + 2) : "";

  const headers = parseHeaders(headerBlock);
  const mimeRoot = walkMime(`${headerBlock}\n\n${body}`);
  const collected = collectMime(mimeRoot);

  const authHeader =
    headerList(headers["authentication-results"]).slice(-1)[0] ||
    headerList(headers["arc-authentication-results"]).slice(-1)[0] ||
    "";

  const received = headerList(headers.received);
  const html = collected.html;
  const text =
    collected.text ||
    (html ? html.replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "");

  return {
    headers,
    subject: decodeMimeWords(headers.subject || ""),
    from: decodeMimeWords(headers.from || ""),
    to: decodeMimeWords(headers.to || ""),
    replyTo: headers["reply-to"] || "",
    date: headers.date || "",
    messageId: headers["message-id"] || "",
    listUnsubscribe: headers["list-unsubscribe"] || "",
    auth: parseAuthResults(authHeader),
    authRaw: authHeader,
    received,
    returnPath: headers["return-path"] || "",
    /* provider placement hints (when the EML was saved from a real inbox) */
    provider: {
      gmailSpam: headers["x-gmail-spam"] || headers["x-gm-spam"] || null,
      gmailLabels: headers["x-gmail-labels"] || null,
      spamStatus: headers["x-spam-status"] || headers["x-spam-level"] || null,
      fbl: headers["x-fbl"] || null,
    },
    text,
    html,
    mime: {
      contentType: mimeRoot.contentType || headers["content-type"] || "text/plain",
      tree: collected.tree,
      depth: Math.max(1, collected.tree.length),
    },
    links: extractLinks(html || body),
    attachments: collected.attachments,
    size: Buffer.byteLength(rawInput || "", "utf8"),
    raw,
  };
}

/** Guess inbox placement from provider headers of a received copy. */
export function guessPlacement(parsed) {
  const p = parsed.provider || {};
  const spamHeader = String(p.spamStatus || "").toLowerCase();
  if (spamHeader.startsWith("yes")) return "spam";
  if (p.gmailSpam && !/^no/i.test(String(p.gmailSpam))) return "spam";
  if (/inbox/.test(String(p.gmailLabels || ""))) return "inbox";
  if (/promotions/.test(String(p.gmailLabels || ""))) return "promo";
  if (/^\s*\d/.test(String(p.spamStatus || ""))) {
    // "Spam: Yes ; Score: …" style
    return /spam:\s*yes/i.test(String(p.spamStatus)) ? "spam" : "inbox";
  }
  return "unknown";
}
