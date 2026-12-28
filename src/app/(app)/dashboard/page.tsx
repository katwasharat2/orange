import type { Metadata } from "next";

import { DashboardHome } from "@/features/dashboard/components/DashboardHome";
import { requireUser } from "@/lib/auth/require-user";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const user = await requireUser();

  return <DashboardHome name={user.name} />;
}
