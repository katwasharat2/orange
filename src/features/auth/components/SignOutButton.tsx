"use client";

import { useState } from "react";

import { Button } from "@/components/ui/Button";
import { authClient, SIGN_OUT_COMPLETED } from "@/lib/auth/auth-client";

const signOutFailure = "Couldn’t sign out. Please try again.";

export function SignOutButton() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function signOut() {
    setPending(true);
    setError("");

    try {
      const result = await authClient.signOut();
      if (!result.error && result.data?.success) {
        window.dispatchEvent(new Event(SIGN_OUT_COMPLETED));
        window.location.replace("/sign-in");
        return;
      }
    } catch {
      // The same message covers connection failures and rejected requests.
    }

    setError(signOutFailure);
    setPending(false);
  }

  return (
    <div>
      <Button variant="outline" disabled={pending} onClick={signOut}>
        {pending ? "Signing out…" : "Sign out"}
      </Button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
