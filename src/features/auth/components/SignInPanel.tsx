import { Brand } from "@/components/layout/Brand";
import { GoogleSignInButton } from "@/features/auth/components/GoogleSignInButton";

export function SignInPanel({
  googleEnabled,
  callbackFailed,
}: {
  googleEnabled: boolean;
  callbackFailed: boolean;
}) {
  return (
    <main className="mx-auto grid min-h-screen max-w-md content-center px-5 py-12">
      <section
        aria-labelledby="sign-in-heading"
        className="rounded-2xl border border-border bg-card p-7 shadow-sm sm:p-9"
      >
        <Brand />
        <h1
          id="sign-in-heading"
          className="mt-7 text-3xl font-semibold tracking-tight"
        >
          Sign in to your workspace
        </h1>
        <p className="mt-3 mb-6 text-sm leading-6 text-muted">
          Use your Google account to continue.
        </p>
        {callbackFailed && (
          <p role="alert" className="mb-4 text-sm text-destructive">
            Google sign-in couldn’t be completed. Please try again.
          </p>
        )}
        <GoogleSignInButton enabled={googleEnabled} />
        {!googleEnabled && (
          <p className="mt-3 text-sm leading-6 text-muted">
            Google sign-in is unavailable until OAuth credentials are
            configured.
          </p>
        )}
      </section>
    </main>
  );
}
