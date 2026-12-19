import { TEMPLATES } from "@/lib/templates";
import TemplatesGrid from "@/components/templates-grid";

export const metadata = { title: "Templates" };

export default function TemplatesPage() {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Templates</h1>
          <p className="mt-1 text-sm text-muted">
            Professionally designed starting points — click “Use” to drop one
            straight into a new campaign.
          </p>
        </div>
      </div>

      <TemplatesGrid templates={TEMPLATES} />
    </div>
  );
}
