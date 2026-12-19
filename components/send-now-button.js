"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "./toast";

export default function SendNowButton({ id, label = "Send now" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function send() {
    if (!confirm("Send this campaign to the audience now?")) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/campaigns/${id}/send`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Send failed");
      toast(`Delivered to ${data.sent.toLocaleString()} subscribers 🚀`, "success");
      router.refresh();
    } catch (e) {
      toast(e.message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button onClick={send} disabled={busy} className="btn btn-primary">
      {busy ? "Sending…" : `🚀 ${label}`}
    </button>
  );
}
