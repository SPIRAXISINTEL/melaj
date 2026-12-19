import crypto from "crypto";
import { NextResponse } from "next/server";
import { getDb, isoNow } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

const DOMAIN_RE = /^(?!-)[a-z0-9-]{1,63}(\.[a-z0-9-]{1,63})+$/i;

function randomDkim() {
  return crypto.randomBytes(32).toString("base64");
}

export async function POST(request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const domain = String(body.domain || "").trim().toLowerCase();
  if (!DOMAIN_RE.test(domain)) {
    return NextResponse.json({ error: "Enter a valid domain like mail.acme.com" }, { status: 400 });
  }

  const db = await getDb();
  const dup = await db.get("SELECT id FROM domains WHERE domain = ?", [domain]);
  if (dup) return NextResponse.json({ error: "Domain already added" }, { status: 409 });

  const info = await db.insert(
    `INSERT INTO domains (domain, status, spf, dkim, dmarc, created_at)
     VALUES (?, 'pending', ?, ?, ?, ?)`,
    [
      domain,
      `v=spf1 include:mail.${domain} ~all`,
      `melaj._domainkey TXT v=DKIM1; k=rsa; p=${randomDkim()}`,
      "v=DMARC1; p=none",
      isoNow(),
    ]
  );

  return NextResponse.json({ ok: true, id: info.lastInsertRowid });
}
