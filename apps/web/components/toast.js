"use client";

import { useEffect, useState } from "react";

let seq = 0;
export function toast(message, kind = "default") {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("melaj-toast", { detail: { id: ++seq, message, kind } })
  );
}

const KIND_STYLE = {
  default: "bg-[var(--color-ink)] text-[var(--color-canvas)]",
  success:
    "text-white bg-[linear-gradient(115deg,var(--color-brand-from),var(--color-brand-to))]",
  error: "bg-[var(--color-danger)] text-white",
};

export default function ToastHost() {
  const [items, setItems] = useState([]);

  useEffect(() => {
    const onToast = (e) => {
      const item = e.detail;
      setItems((prev) => [...prev, item]);
      setTimeout(() => {
        setItems((prev) => prev.filter((i) => i.id !== item.id));
      }, 3200);
    };
    window.addEventListener("melaj-toast", onToast);
    return () => window.removeEventListener("melaj-toast", onToast);
  }, []);

  return (
    <div className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2">
      {items.map((i) => (
        <div
          key={i.id}
          className={`fade-up rounded-full px-4 py-2.5 text-sm font-semibold shadow-lg ${
            KIND_STYLE[i.kind] || KIND_STYLE.default
          }`}
          role="status"
        >
          {i.message}
        </div>
      ))}
    </div>
  );
}
