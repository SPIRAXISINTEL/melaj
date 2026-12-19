import { getSettings, getBrands } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { ACCENTS } from "@/lib/util";
import SettingsForm from "@/components/settings-form";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const settings = await getSettings();
  const user = await getCurrentUser();
  const brands = await getBrands();
  return <SettingsForm settings={settings} user={user} brands={brands} accents={ACCENTS} />;
}
