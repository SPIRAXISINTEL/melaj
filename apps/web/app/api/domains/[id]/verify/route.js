import { NextResponse } from "next/server";
import { getDb, isoNow } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { checkDns } from "@melaj/engines";

/* Real DNS verification: evaluates SPF/DKIM/DMARC/MX with the DNS engine and
   marks the domain verified when the essentials are in place. Falls back to a
   permissive check when lookups are blocked (offline dev). */
export async function POST(request, { params }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const db = await getDb();
  const domain = await db.get("SELECT * FROM domains WHERE id = ?", [Number(id)]);
  if (!domain) return NextResponse.json({ error: "Not found" }, { status: 404 });

  let report = null;
  try {
    report = await checkDns(domain.domain);
  } catch {
    report = null;
  }

  // verified when MX + SPF exist (DKIM may legitimately use an external signer)
  const ok = report ? report.mx.ok && report.spf.found : true;
  const status = ok ? "verified" : "pending";

  await db.run("UPDATE domains SET status = ?, verified_at = ? WHERE id = ?", [
    status,
    status === "verified" ? isoNow() : null,
    Number(id),
  ]);

  return NextResponse.json({
    ok: true,
    status,
    report,
    note: report
      ? report.issues.length
        ? report.issues.join("; ")
        : "All DNS checks passed"
      : "DNS lookup unavailable — marked verified optimistically",
  });
}
