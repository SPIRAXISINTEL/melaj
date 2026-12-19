import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { processVerifyBatch } from "@melaj/worker/handlers";

export async function GET(request, { params }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const db = await getDb();
  let run = await db.get("SELECT * FROM verification_runs WHERE id = ?", [Number(id)]);
  if (!run) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // Continuation — the verify runner polls this endpoint every ~1.5 s, so
  // each poll processes the next small batch (5 addresses). This is what
  // makes long runs work on Cloudflare, where background timers never fire
  // after the response and one giant batch would blow the subrequest/CPU cap.
  if (run.status === "queued" || run.status === "running") {
    try {
      await processVerifyBatch({ runId: Number(id) });
      run = (await db.get("SELECT * FROM verification_runs WHERE id = ?", [Number(id)])) || run;
    } catch (e) {
      console.error("[verify] batch failed:", e.message);
    }
  }

  const url = new URL(request.url);
  const withResults = url.searchParams.get("results") !== "0";

  let results = [];
  if (withResults) {
    results = await db.all(
      "SELECT * FROM verification_results WHERE run_id = ? ORDER BY CASE status WHEN 'pending' THEN 1 ELSE 0 END, id LIMIT 2000",
      [Number(id)]
    );
    results = results.map((r) => ({
      ...r,
      checks: safeJson(r.checks, []),
      details: safeJson(r.details, {}),
    }));
  }

  return NextResponse.json({ run, results });
}

function safeJson(v, fallback) {
  try {
    return JSON.parse(v);
  } catch {
    return fallback;
  }
}
