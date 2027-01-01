import type { Metadata } from "next";

import { DashboardHome } from "@/features/dashboard/components/DashboardHome";
import { requireUser } from "@/lib/auth/require-user";
import { getAiAvailability } from "@/lib/ai/ai-config";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  await requireUser();
  return <DashboardHome ai={getAiAvailability(process.env)} />;
}
