import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { getCloudflareEnv } from "@melaj/db";

/* Serves stored uploads: R2 on Cloudflare, public/ disk on Node/Docker.
 * Path traversal is rejected before any lookup. */

const CONTENT_TYPES = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".gif": "image/gif",
};

export async function GET(request, ctx) {
  // Next exposes a [...key] catch-all as params.key (an array) — NOT
  // params["...key"]. The old lookup was always undefined → key "" → every
  // uploaded file404'd (logo serving never worked on any platform).
  const p = (await ctx.params) || {};
  const raw = Array.isArray(p.key) ? p.key.join("/") : String(p.key || "");
  const key = decodeURIComponent(raw);
  if (!key || key.includes("..") || key.startsWith("/")) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const ext = path.extname(key).toLowerCase();
  const type = CONTENT_TYPES[ext] || "application/octet-stream";

  const env = await getCloudflareEnv();
  if (env?.BUCKET?.get) {
    const obj = await env.BUCKET.get(key);
    if (!obj) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const buf = Buffer.from(await obj.arrayBuffer());
    return new NextResponse(buf, {
      headers: {
        "Content-Type": obj.httpMetadata?.contentType || type,
        "Cache-Control": "public, max-age=86400",
      },
    });
  }

  try {
    const abs = path.join(process.cwd(), "public", key);
    if (!abs.startsWith(path.join(process.cwd(), "public"))) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    const buf = fs.readFileSync(abs);
    return new NextResponse(buf, {
      headers: { "Content-Type": type, "Cache-Control": "public, max-age=86400" },
    });
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
}
