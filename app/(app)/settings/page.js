import { getSettings } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { ACCENTS } from "@/lib/util";
import SettingsForm from "@/components/settings-form";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const settings = getSettings();
  const user = await getCurrentUser();
  return <SettingsForm settings={settings} user={user} accents={ACCENTS} />;
}
