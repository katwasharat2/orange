import { ExtractionWorkspace } from "@/features/extraction/components/ExtractionWorkspace";

export function DashboardHome({
  extractionEnabled,
}: {
  extractionEnabled: boolean;
}) {
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">Dashboard</h1>
      <ExtractionWorkspace enabled={extractionEnabled} />
    </>
  );
}
