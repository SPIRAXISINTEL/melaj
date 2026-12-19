import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getSettings } from "@/lib/db";
import AuthScreen from "@/components/auth-screen";

export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");
  const s = await getSettings();
  return (
    <AuthScreen
      mode="login"
      brandName={s.brand_name}
      tagline={s.tagline}
      logoPath={s.logo_path}
    />
  );
}
