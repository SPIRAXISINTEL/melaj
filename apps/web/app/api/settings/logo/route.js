import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb, getActiveBrand } from "@/lib/db";
import { getCloudflareEnv } from "@melaj/db";

const MAX_SIZE = 2 * 1024 * 1024; // 2 MB

export async function POST(request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let form;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form data" }, { status: 400 });
  }

  const file = form.get("file");
  if (!file || typeof file === "string") {
    return NextResponse.json({ error: "No file provided" }, { status: 400 });
  }
  if (!file.type?.startsWith("image/")) {
    return NextResponse.json({ error: "Only image files are allowed" }, { status: 400 });
  }
  if (file.size > MAX_SIZE) {
    return NextResponse.json({ error: "Image must be under 2 MB" }, { status: 400 });
  }

  const ext =
    { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/svg+xml": "svg" }[
      file.type
    ] || "png";

  const bytes = Buffer.from(await file.arrayBuffer());
  const name = `logo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  let logoPath;

  /* Storage order:
   *   Cloudflare (R2 binding present) → R2, served via /api/file/…
   *   Node / Docker                  → public/uploads on disk
   *   Neither                        → clear 503 (never a 500 stack trace) */
  const env = await getCloudflareEnv();
  if (env?.BUCKET?.put) {
    await env.BUCKET.put(`uploads/${name}`, bytes, {
      httpMetadata: { contentType: file.type },
    });
    logoPath = `/api/file/uploads/${name}`;
  } else {
    try {
      const dir = path.join(process.cwd(), "public", "uploads");
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, name), bytes);
      // Serve through /api/file on every platform: Next does not reliably
      // serve public/ files added AFTER build, while the file route reads
      // public/uploads from disk directly (and R2 when the binding exists).
      logoPath = `/api/file/uploads/${name}`;
    } catch (e) {
      return NextResponse.json(
        {
          error:
            "File storage unavailable on this deployment — create the R2 bucket " +
            "(npx wrangler r2 bucket create melaj-assets) and redeploy.",
        },
        { status: 503 }
      );
    }
  }

  const brand = await getActiveBrand();
  const db = await getDb();
  await db.run("UPDATE brands SET logo_path = ? WHERE id = ?", [logoPath, brand.id]);

  return NextResponse.json({ ok: true, path: logoPath });
}
