/* Email existence verification — the "Reacher" integration.
 *
 *   1. If REACHER_URL is set  → POST {REACHER_URL}/v0/check_email (reacherhq/backend)
 *   2. Always available       → builtin pipeline mirroring Reacher's checks:
 *                               syntax → role → disposable → MX → SMTP RCPT probe
 *
 * Reacher output mapping (is_reachable): safe → deliverable, risky → risky,
 * invalid → invalid, unknown → unknown.
 */

import { lookupMx, lookupA } from "./dns.js";
import { ROLE_ACCOUNTS, DISPOSABLE_DOMAINS } from "./lists.js";

const SYNTAX_RE = /^[^\s@,;:<>()\[\]\\"]+@[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i;

function timeout(promise, ms) {
  let t;
  return Promise.race([
    promise.finally(() => clearTimeout(t)),
    new Promise((_, rej) => {
      t = setTimeout(() => rej(new Error("timeout")), ms);
    }),
  ]);
}

/** SMTP RCPT TO probe against the domain's MX (best-effort, never throws).
 *  node:net is imported lazily — Cloudflare Workers has no outbound sockets,
 *  so there we return an unreachable result and the caller degrades gracefully. */
async function smtpProbe(mxHost, email, from, ms) {
  let net;
  try {
    net = (await import("net")).default;
  } catch {
    return { can_connect: false, code: 0, reason: "SMTP sockets unavailable on this runtime" };
  }
  return new Promise((resolve) => {
    let socket;
    try {
      socket = net.connect({ host: mxHost, port: 25 });
    } catch (e) {
      resolve({ can_connect: false, code: 0, reason: String(e?.message || e) });
      return;
    }
    let step = 0;
    let buf = "";
    const done = (result) => {
      socket.destroy();
      resolve(result);
    };
    const timer = setTimeout(() => done({ can_connect: step > 0, code: 0, reason: "timeout" }), ms);

    socket.setTimeout(ms);
    socket.on("connect", () => socket.write(`EHLO verify.melaj.app\r\n`));
    socket.on("data", (d) => {
      buf += d.toString("utf8");
      if (!/\r\n$/.test(buf)) return;
      const code = parseInt(buf.slice(0, 3), 10);
      const reply = buf;
      buf = "";
      if (step === 0) {
        if (code === 220) socket.write(`EHLO verify.melaj.app\r\n`);
        else return done({ can_connect: false, code, reason: reply.trim() });
        step = 1;
      } else if (step === 1) {
        if (code === 250) socket.write(`MAIL FROM:<verify@melaj.app>\r\n`);
        else return done({ can_connect: false, code, reason: reply.trim() });
        step = 2;
      } else if (step === 2) {
        if (code === 250) socket.write(`RCPT TO:<${email}>\r\n`);
        else return done({ can_connect: true, code, reason: reply.trim() });
        step = 3;
      } else if (step === 3) {
        clearTimeout(timer);
        const ok = code === 250;
        done({
          can_connect: true,
          code,
          deliverable: ok,
          catch_all: code === 250 && /catch|grey|deferred/i.test(reply),
          reason: reply.trim().split("\r\n").pop() || "",
        });
      }
    });
    socket.on("error", (e) => {
      clearTimeout(timer);
      done({ can_connect: false, code: 0, reason: e.message });
    });
    socket.on("timeout", () => {
      clearTimeout(timer);
      done({ can_connect: step > 0, code: 0, reason: "timeout" });
    });
  });
}

async function callReacher(email, opts) {
  const base = (process.env.REACHER_URL || "").replace(/\/$/, "");
  if (!base) return null;
  const timeoutMs = opts.reacherTimeoutMs || 15000;
  try {
    const res = await timeout(
      fetch(`${base}/v0/check_email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to_email: email }),
      }),
      timeoutMs
    );
    if (!res.ok) throw new Error(`reacher HTTP ${res.status}`);
    const data = await res.json();
    const reach = data.is_reachable || "unknown";
    return {
      engine: "reacher",
      raw: data,
      status:
        reach === "safe" ? "deliverable" : reach === "risky" ? "risky" : reach === "invalid" ? "invalid" : "unknown",
      details: {
        disposable: !!data.misc?.is_disposable,
        role: !!data.misc?.is_role_account,
        mx: { records: data.mx?.records || [], ok: !!data.mx?.accepts_mail },
        smtp: data.smtp || {},
        syntax: data.syntax || {},
      },
    };
  } catch (e) {
    return { engine: "reacher-error", error: e.message };
  }
}

/**
 * Full pre-send verification for one address.
 * @returns {{email,status,score,checks,details,engine}}
 */
export async function verifyEmail(email, opts = {}) {
  const addr = String(email || "").trim().toLowerCase();
  const checks = [];
  const t0 = Date.now();

  const local = addr.split("@")[0] || "";
  const domain = addr.split("@")[1] || "";

  /* 1. syntax */
  const syntaxOk = SYNTAX_RE.test(addr);
  checks.push({ id: "syntax", label: "Syntax", state: syntaxOk ? "pass" : "fail" });
  if (!syntaxOk) {
    return {
      email: addr,
      status: "invalid",
      score: 0,
      checks,
      details: { syntax: { valid: false } },
      engine: "builtin",
      ms: Date.now() - t0,
    };
  }

  /* 2. role account */
  const isRole = ROLE_ACCOUNTS.has(local);
  checks.push({
    id: "role",
    label: "Role account",
    state: isRole ? "warn" : "pass",
    detail: isRole ? `${local}@ is a role address` : undefined,
  });

  /* 3. disposable */
  const isDisposable = DISPOSABLE_DOMAINS.has(domain);
  checks.push({
    id: "disposable",
    label: "Disposable domain",
    state: isDisposable ? "fail" : "pass",
  });

  /* 4. MX records */
  let mxRecords = [];
  try {
    mxRecords = (await timeout(lookupMx(domain), 5000)) || [];
    mxRecords.sort((a, b) => a.priority - b.priority);
  } catch {
    // RFC fallback: A record acts as implicit MX
    try {
      const a = await timeout(lookupA(domain), 4000);
      mxRecords = a.length ? [{ exchange: domain, priority: 0 }] : [];
    } catch {
      mxRecords = [];
    }
  }
  const mxOk = mxRecords.length > 0;
  checks.push({
    id: "mx",
    label: "MX records",
    state: mxOk ? "pass" : "fail",
    detail: mxOk ? `${mxRecords.length} exchanger(s)` : "no mail exchanger",
  });

  /* 5. Reacher (if configured) or builtin SMTP probe */
  let engine = "builtin";
  let status = "unknown";
  let smtp = {};
  let reacherRes = null;

  if (process.env.REACHER_URL && !opts.skipReacher) {
    reacherRes = await callReacher(addr, opts);
    if (reacherRes && !reacherRes.error) {
      engine = "reacher";
      status = reacherRes.status;
      smtp = reacherRes.details.smtp || {};
      if (reacherRes.details.mx) mxRecords = reacherRes.details.mx.records.map((x) => ({ exchange: x }));
    }
  }

  if (engine === "builtin" && mxOk && opts.smtp !== false) {
    const probeMs = Number(process.env.SMTP_VERIFY_TIMEOUT_MS || 4000);
    smtp = await smtpProbe(mxRecords[0].exchange, addr, opts.from || "verify@melaj.app", probeMs);
    if (smtp.can_connect) {
      status = smtp.deliverable ? "deliverable" : smtp.code === 550 ? "invalid" : "unknown";
      checks.push({
        id: "smtp",
        label: "SMTP probe",
        state: smtp.deliverable ? "pass" : smtp.code === 550 ? "fail" : "warn",
        detail: smtp.reason,
      });
    } else {
      checks.push({ id: "smtp", label: "SMTP probe", state: "skip", detail: smtp.reason || "port 25 unreachable" });
    }
  } else if (engine === "reacher") {
    checks.push({
      id: "smtp",
      label: "SMTP (Reacher)",
      state: smtp.is_deliverable ? "pass" : status === "invalid" ? "fail" : "warn",
      detail: smtp.is_disabled ? "mailbox disabled" : smtp.is_catch_all ? "catch-all" : undefined,
    });
  }

  /* 6. compose final status (most severe wins) */
  if (isDisposable) status = "invalid";
  else if (status === "unknown" && !mxOk) status = "invalid";
  else if (status === "deliverable" && (isRole || smtp.is_catch_all)) status = "risky";
  else if (status === "unknown" && !smtp.can_connect) status = mxOk ? "risky" : "invalid";

  /* 7. score 0–100 */
  let score = 0;
  if (status === "deliverable") score = 88;
  else if (status === "risky") score = 58;
  else if (status === "unknown") score = 35;
  if (isRole) score -= 12;
  if (isDisposable) score -= 40;
  if (smtp.is_catch_all) score -= 15;
  score = Math.max(0, Math.min(100, score));

  return {
    email: addr,
    domain,
    status,
    score,
    checks,
    engine,
    details: {
      role: isRole,
      disposable: isDisposable,
      mx: { records: mxRecords.map((m) => m.exchange || m), ok: mxOk },
      smtp,
      reacher: reacherRes?.raw || null,
    },
    ms: Date.now() - t0,
  };
}
