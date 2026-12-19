import { NextResponse } from "next/server";
import { getDb, getActiveBrand, isoNow } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { ACCENTS } from "@/lib/util";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FIELDS = [
  "name",
  "tagline",
  "accent",
  "logo_path",
  "sender_name",
  "sender_email",
  "reply_to",
  "support_email",
];

/* Updates the active white-label brand (multi-tenant settings). */
export async function POST(request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  // create a new brand?
  if (body.__create) {
    const name = String(body.name || "").trim();
    if (!name) return NextResponse.json({ error: "Brand name is required" }, { status: 400 });
    const db = await getDb();
    const info = await db.insert(
      `INSERT INTO brands (name, tagline, accent, logo_path, sender_name, sender_email, reply_to, support_email, is_default, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      [
        name,
        String(body.tagline || ""),
        ACCENTS[body.accent] ? body.accent : "orchid",
        "/logo.png",
        String(body.sender_name || `${name} Team`),
        String(body.sender_email || `news@${name.toLowerCase().replace(/[^a-z0-9]/g, "")}.com`),
        String(body.reply_to || ""),
        String(body.support_email || ""),
        isoNow(),
      ]
    );
    return NextResponse.json({ ok: true, id: info.lastInsertRowid, created: true });
  }

  const brand = await getActiveBrand();
  if (!brand?.id) return NextResponse.json({ error: "No brand found" }, { status: 404 });

  const sets = [];
  const args = [];
  for (const key of FIELDS) {
    if (!(key in body)) continue;
    let value = String(body[key] ?? "").trim();
    if (key === "name" && !value)
      return NextResponse.json({ error: "Brand name cannot be empty" }, { status: 400 });
    if (key === "accent" && !ACCENTS[value])
      return NextResponse.json({ error: "Unknown accent" }, { status: 400 });
    if (["sender_email", "reply_to", "support_email"].includes(key) && value && !EMAIL_RE.test(value))
      return NextResponse.json({ error: `Invalid email for ${key.replace("_", " ")}` }, { status: 400 });
    if (key === "logo_path" && value && (!value.startsWith("/") || value.startsWith("//")))
      return NextResponse.json({ error: "Invalid logo path" }, { status: 400 });
    sets.push(`${key} = ?`);
    args.push(value);
  }

  if (!sets.length) return NextResponse.json({ error: "Nothing to update" }, { status: 400 });

  const db = await getDb();
  await db.run(`UPDATE brands SET ${sets.join(", ")} WHERE id = ?`, [...args, brand.id]);
  return NextResponse.json({ ok: true });
}
