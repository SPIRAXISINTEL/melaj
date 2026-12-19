import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

/* Full deliverability report (HappyDeliver-style A–F) for the reports page. */
export async function GET(request, { params }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const db = await getDb();
  const report = await db.get("SELECT * FROM deliverability_reports WHERE id = ?", [
    Number(id),
  ]);
  if (!report) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const parse = (v, f) => {
    try {
      return JSON.parse(v);
    } catch {
      return f;
    }
  };

  return NextResponse.json({
    report: {
      ...report,
      factors: parse(report.factors, []),
      summary: report.summary,
      headers: parse(report.headers, {}),
      mime: parse(report.mime, {}),
      links: parse(report.links, []),
    },
  });
}
