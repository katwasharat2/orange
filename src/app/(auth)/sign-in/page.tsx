import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { SignInPanel } from "@/features/auth/components/SignInPanel";
import { getCurrentUser } from "@/lib/auth/require-user";
import { readGoogleCredentials } from "@/lib/env";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const { error } = await searchParams;
  const googleEnabled = Boolean(readGoogleCredentials(process.env));

  if (googleEnabled && (await getCurrentUser())) {
    redirect("/dashboard");
  }

  return (
    <SignInPanel
      googleEnabled={googleEnabled}
      callbackFailed={error !== undefined}
    />
  );
}
