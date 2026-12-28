"use client";

import { useState } from "react";

import { Button } from "@/components/ui/Button";
import { authClient } from "@/lib/auth/auth-client";

const signInFailure = "Google sign-in couldn’t start. Please try again.";

export function GoogleSignInButton({ enabled }: { enabled: boolean }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function signIn() {
    setPending(true);
    setError("");

    try {
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/dashboard",
        errorCallbackURL: "/sign-in",
      });
      if (result.data?.redirect) {
        return;
      }
    } catch {
      // The same message covers connection failures and rejected requests.
    }

    setError(signInFailure);
    setPending(false);
  }

  return (
    <>
      <Button
        className="w-full"
        disabled={!enabled || pending}
        onClick={signIn}
      >
        {pending ? "Connecting to Google…" : "Continue with Google"}
      </Button>
      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}
    </>
  );
}
