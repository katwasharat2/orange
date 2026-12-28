import type { ReactNode } from "react";

import { DashboardShell } from "@/components/layout/DashboardShell";
import { SignOutButton } from "@/features/auth/components/SignOutButton";
import { requireUser } from "@/lib/auth/require-user";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();

  return (
    <DashboardShell email={user.email} accountAction={<SignOutButton />}>
      {children}
    </DashboardShell>
  );
}
