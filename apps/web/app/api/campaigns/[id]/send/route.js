import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { sendCampaign } from "@/lib/send";

export async function POST(request, { params }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const result = await sendCampaign(Number(id));
  if (result.error) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json(result);
}
