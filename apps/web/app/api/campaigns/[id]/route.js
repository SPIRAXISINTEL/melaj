import { NextResponse } from "next/server";
import { getDb, getCampaign } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export async function PATCH(request, { params }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const campaign = await getCampaign(id);
  if (!campaign) return NextResponse.json({ error: "Not found" }, { status: 404 });

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const fields = ["name", "subject", "from_name", "from_email", "body"];
  const sets = [];
  const args = [];
  for (const f of fields) {
    if (typeof body[f] === "string") {
      sets.push(`${f} = ?`);
      args.push(body[f]);
    }
  }
  if (body.list_id !== undefined) {
    sets.push("list_id = ?");
    args.push(body.list_id ? Number(body.list_id) : null);
  }
  if (body.variants !== undefined) {
    sets.push("variants = ?");
    args.push(body.variants ? JSON.stringify(body.variants) : null);
  }
  if (sets.length) {
    const db = await getDb();
    await db.run(`UPDATE campaigns SET ${sets.join(", ")} WHERE id = ?`, [...args, id]);
  }
  return NextResponse.json({ ok: true, campaign: await getCampaign(id) });
}

export async function DELETE(request, { params }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const campaign = await getCampaign(id);
  if (!campaign) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const db = await getDb();
  await db.run("DELETE FROM campaigns WHERE id = ?", [id]);
  return NextResponse.json({ ok: true });
}
