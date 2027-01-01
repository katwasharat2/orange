import { ExtractionWorkspace } from "@/features/extraction/components/ExtractionWorkspace";
import type { AiAvailability } from "@/lib/ai/ai-config";

export function DashboardHome({ ai }: { ai: AiAvailability | null }) {
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">Dashboard</h1>
      <ExtractionWorkspace ai={ai} />
    </>
  );
}
