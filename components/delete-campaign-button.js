"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "./toast";

export default function DeleteCampaignButton({ id, name }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function remove() {
    if (!confirm(`Delete "${name}"? This cannot be undone.`)) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/campaigns/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");
      toast("Campaign deleted");
      router.push("/campaigns");
      router.refresh();
    } catch (e) {
      toast(e.message, "error");
      setBusy(false);
    }
  }

  return (
    <button onClick={remove} disabled={busy} className="btn btn-danger">
      {busy ? "Deleting…" : "Delete"}
    </button>
  );
}
