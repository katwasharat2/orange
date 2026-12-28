import type { Metadata } from "next";

import { TemplateManager } from "@/features/templates/components/TemplateManager";
import { requireUser } from "@/lib/auth/require-user";

export const metadata: Metadata = { title: "Templates" };

export default async function TemplatesPage() {
  await requireUser();
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">Templates</h1>
      <p className="mt-2 text-sm leading-6 text-muted">
        Map candidate fields to your client’s spreadsheet columns.
      </p>
      <TemplateManager />
    </>
  );
}
