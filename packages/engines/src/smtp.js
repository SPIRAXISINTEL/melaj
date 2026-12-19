/* Real SMTP relay (nodemailer) with simulated fallback.
   SMTP_HOST unset → demo mode returns a plausible simulated result. */

export function smtpConfigured() {
  return !!(process.env.SMTP_HOST && process.env.SMTP_PORT);
}

export async function sendViaSmtp({ to, subject, html, text, from, fromName }) {
  const fromAddr = from || process.env.SMTP_USER || "news@melaj.app";

  if (!smtpConfigured()) {
    /* simulated delivery — pick a plausible placement for seed tests */
    const roll = Math.random();
    const placement = roll < 0.72 ? "inbox" : roll < 0.9 ? "promo" : "spam";
    return {
      mode: "simulated",
      messageId: `<sim-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@melaj.local>`,
      accepted: [to],
      placement,
      note: "SMTP_HOST not configured — simulated send (demo mode)",
    };
  }

  // nodemailer stays OUT of the Cloudflare bundle: the specifier is a variable
  // (bundlers can't resolve it), so on Workers the import fails and we fall
  // back to a simulated result — real SMTP only exists on Node/Docker.
  let nodemailer;
  try {
    // .join() is a RUNTIME call — bundlers (esbuild folds "a"+"b" literals!)
    // cannot resolve the specifier, so nodemailer stays out of the Worker.
    const name = ["nod", "emailer"].join("");
    const mod = await import(/* webpackIgnore: true */ name);
    nodemailer = mod.default;
  } catch {
    return {
      accepted: [],
      placement: "unknown",
      note: "SMTP transport unavailable on this runtime — simulated send",
    };
  }
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || "" }
      : undefined,
    connectionTimeout: 10000,
    greetingTimeout: 8000,
  });

  const info = await transport.sendMail({
    from: `${fromName || from || "Melaj"} <${fromAddr}>`,
    to,
    subject,
    html,
    text: text || undefined,
  });

  return {
    mode: "smtp",
    messageId: info.messageId,
    accepted: info.accepted || [to],
    response: info.response,
  };
}
