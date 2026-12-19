import { NextResponse } from "next/server";
import { setSetting } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { ACCENTS } from "@/lib/util";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED = [
  "brand_name",
  "tagline",
  "accent",
  "sender_name",
  "sender_email",
  "reply_to",
  "support_email",
  "logo_path",
];

export async function POST(request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  for (const key of ALLOWED) {
    if (!(key in body)) continue;
    let value = String(body[key] ?? "").trim();

    if (key === "brand_name" && !value)
      return NextResponse.json({ error: "Brand name cannot be empty" }, { status: 400 });
    if (key === "accent" && !ACCENTS[value])
      return NextResponse.json({ error: "Unknown accent" }, { status: 400 });
    if (["sender_email", "reply_to", "support_email"].includes(key) && value && !EMAIL_RE.test(value))
      return NextResponse.json({ error: `Invalid email for ${key.replace("_", " ")}` }, { status: 400 });
    if (key === "logo_path" && value && (!value.startsWith("/") || value.startsWith("//")))
      return NextResponse.json({ error: "Invalid logo path" }, { status: 400 });

    setSetting(key, value);
  }

  return NextResponse.json({ ok: true });
}
