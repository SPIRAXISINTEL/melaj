import { NextResponse } from "next/server";
import { getDb, isoNow } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { enqueue } from "@/lib/queue";

/* Upload the .EML you received in the seed inbox → full analysis
   (headers, MIME, links, spam engines, A–F deliverability grade). */
export async function POST(request, { params }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  let raw = "";

  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const file = form.get("file") || form.get("eml");
    if (!file || typeof file === "string")
      return NextResponse.json({ error: "No .EML file provided" }, { status: 400 });
    if (file.size > 2 * 1024 * 1024)
      return NextResponse.json({ error: "EML too large (2 MB max)" }, { status: 400 });
    raw = await file.text();
  } else {
    const body = await request.json().catch(() => null);
    raw = String(body?.raw || "");
  }

  if (!raw.trim() || !/^(From:|Return-Path:|Received:|MIME-Version:)/im.test(raw)) {
    return NextResponse.json(
      { error: "That doesn't look like an RFC822/.EML message" },
      { status: 400 }
    );
  }

  const db = await getDb();
  const test = await db.get("SELECT * FROM inbox_tests WHERE id = ?", [Number(id)]);
  if (!test) return NextResponse.json({ error: "Test not found" }, { status: 404 });

  await db.run("UPDATE inbox_tests SET eml_raw = ?, eml_name = ?, status = 'analyzing' WHERE id = ?", [
    raw,
    String(id) + ".eml",
    Number(id),
  ]);

  const job = await enqueue("analyze-eml", { testId: Number(id) });
  return NextResponse.json({ ok: true, jobId: job.jobId, mode: job.mode, analyzed_at: isoNow() });
}
