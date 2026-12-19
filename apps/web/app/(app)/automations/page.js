import { getAutomations } from "@/lib/db";
import AutomationsGrid from "@/components/automations-grid";

export const metadata = { title: "Automations" };

export default async function AutomationsPage() {
  const automations = await getAutomations();
  const active = automations.filter((a) => a.status === "active").length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Automations</h1>
          <p className="mt-1 text-sm text-muted">
            {active} of {automations.length} journeys running · trigger-based
            emails that send themselves.
          </p>
        </div>
      </div>

      <AutomationsGrid automations={automations} />
    </div>
  );
}
