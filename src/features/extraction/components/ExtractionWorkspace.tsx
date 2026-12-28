"use client";

import { useEffect, useState, type FormEvent } from "react";

import { CandidateInput } from "@/features/extraction/components/CandidateInput";
import {
  extractionEnvelopeSchema,
  extractionInputSchema,
  type ExtractionResult,
} from "@/features/extraction/extraction.schema";
import { CandidateReview } from "@/features/review/components/CandidateReview";
import { SIGN_OUT_COMPLETED } from "@/lib/auth/auth-client";

const unknownOutcome =
  "The request outcome is unknown. Starting another extraction may use a credit.";

export function ExtractionWorkspace({ enabled }: { enabled: boolean }) {
  const [notes, setNotes] = useState("");
  const [result, setResult] = useState<ExtractionResult | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const hasDraft = Boolean(notes.length);

  useEffect(() => {
    if (!hasDraft) return;

    function warnBeforeLeaving(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    function clearOnSignOut() {
      window.removeEventListener("beforeunload", warnBeforeLeaving);
      setNotes("");
      setResult(null);
    }

    window.addEventListener("beforeunload", warnBeforeLeaving);
    window.addEventListener(SIGN_OUT_COMPLETED, clearOnSignOut);
    return () => {
      window.removeEventListener("beforeunload", warnBeforeLeaving);
      window.removeEventListener(SIGN_OUT_COMPLETED, clearOnSignOut);
    };
  }, [hasDraft]);

  function clearWorkspace() {
    setNotes("");
    setResult(null);
    setError("");
  }

  async function runExtraction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!enabled || pending || result) return;
    const parsed = extractionInputSchema.safeParse({
      requestId: crypto.randomUUID(),
      notes,
    });
    if (!parsed.success) {
      setError("Paste valid candidate notes to start extraction.");
      return;
    }

    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const payload = extractionEnvelopeSchema.safeParse(await response.json());
      if (!payload.success) setError(unknownOutcome);
      else if ("error" in payload.data) setError(payload.data.error.message);
      else if (response.ok) setResult(payload.data.data);
      else setError(unknownOutcome);
    } catch {
      setError(unknownOutcome);
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <p className="mt-2 text-sm leading-6 text-muted">
        Extract and verify details for one candidate. Notes and edits are
        cleared when you leave the page.
      </p>
      <div className="mt-6 grid items-start gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <CandidateInput
          notes={notes}
          pending={pending}
          hasResult={Boolean(result)}
          enabled={enabled}
          error={error}
          onChange={(value) => {
            setNotes(value);
            setError("");
          }}
          onExtract={runExtraction}
          onClear={clearWorkspace}
        />
        <CandidateReview
          key={result?.candidateId}
          result={result}
          pending={pending}
        />
      </div>
    </>
  );
}
