"use client";

import { useState } from "react";

import { Button } from "@/components/ui/Button";
import type { CandidateFieldKey } from "@/features/extraction/extraction.schema";
import { buildFollowUp } from "@/features/review/follow-up";

export function FollowUpMessage({ fields }: { fields: CandidateFieldKey[] }) {
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const message = buildFollowUp(fields);
  if (!message) return null;

  async function copy() {
    setStatus("");
    setError("");
    try {
      await navigator.clipboard.writeText(message);
      setStatus("Follow-up copied.");
    } catch {
      setError(
        "Clipboard unavailable. Select the message to copy it manually.",
      );
    }
  }

  return (
    <details className="mt-3 rounded-md border border-border p-3">
      <summary className="cursor-pointer text-sm font-semibold text-primary">
        Follow-up for required fields
      </summary>
      <textarea
        aria-label="Follow-up message"
        readOnly
        value={message}
        rows={Math.min(fields.length + 4, 10)}
        className="mt-2 w-full rounded-md border border-border bg-background p-2 text-sm"
      />
      <Button variant="outline" className="mt-2" onClick={copy}>
        Copy follow-up
      </Button>
      {status && (
        <p role="status" className="mt-2 text-sm text-muted">
          {status}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </details>
  );
}
