import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getSettings, getBrands } from "@/lib/db";
import { ACCENTS } from "@/lib/util";
import TopNav from "@/components/top-nav";

export async function generateMetadata() {
  const s = await getSettings();
  return {
    title: { default: `Dashboard · ${s.brand_name}`, template: `%s · ${s.brand_name}` },
  };
}

export default async function AppLayout({ children }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const s = await getSettings();
  const brands = await getBrands();
  const accent = ACCENTS[s.accent] || ACCENTS.orchid;
  const brandVars = {
    "--color-brand": accent.solid,
    "--color-brand-from": accent.from,
    "--color-brand-to": accent.to,
  };

  return (
    <div style={brandVars} className="min-h-screen">
      <TopNav user={user} settings={s} brands={brands} />
      <main className="mx-auto w-full max-w-[1440px] px-4 py-6">
        <div className="fade-up">{children}</div>
      </main>
      <footer className="mx-auto w-full max-w-[1440px] px-4 pb-8 pt-2">
        <p className="text-center text-xs text-muted">
          {s.brand_name} · self-hosted mail, newsletters &amp; campaigns · data
          stays on your server
        </p>
      </footer>
    </div>
  );
}
