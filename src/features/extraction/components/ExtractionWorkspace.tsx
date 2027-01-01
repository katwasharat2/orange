"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";

import { CandidateInput } from "@/features/extraction/components/CandidateInput";
import {
  extractionEnvelopeSchema,
  extractionInputSchema,
  type ExtractionResult,
} from "@/features/extraction/extraction.schema";
import { CandidateReview } from "@/features/review/components/CandidateReview";
import type { AiAvailability } from "@/lib/ai/ai-config";
import { SIGN_OUT_COMPLETED } from "@/lib/auth/auth-client";
import { resumeKind } from "@/lib/documents/upload-validation";

const unknownOutcome =
  "The request outcome is unknown. Starting another extraction may use a credit.";

export function ExtractionWorkspace({ ai }: { ai: AiAvailability | null }) {
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ExtractionResult | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef<AbortController | null>(null);
  const hasDraft = Boolean(notes.length || file);
  const clearWorkspace = useCallback(() => {
    inFlight.current?.abort();
    inFlight.current = null;
    setNotes("");
    setFile(null);
    setResult(null);
    setPending(false);
    setError("");
  }, []);

  useEffect(() => () => inFlight.current?.abort(), []);

  useEffect(() => {
    if (!hasDraft) return;

    function warnBeforeLeaving(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    function clearOnSignOut() {
      window.removeEventListener("beforeunload", warnBeforeLeaving);
      clearWorkspace();
    }

    window.addEventListener("beforeunload", warnBeforeLeaving);
    window.addEventListener(SIGN_OUT_COMPLETED, clearOnSignOut);
    return () => {
      window.removeEventListener("beforeunload", warnBeforeLeaving);
      window.removeEventListener(SIGN_OUT_COMPLETED, clearOnSignOut);
    };
  }, [clearWorkspace, hasDraft]);

  function chooseFiles(files: FileList) {
    if (inFlight.current || result) return;
    if (files.length !== 1) {
      setError("Choose one resume per candidate.");
      return;
    }
    try {
      resumeKind(files[0]);
      setFile(files[0]);
      setError("");
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Choose a PDF or DOCX resume.",
      );
    }
  }

  async function runExtraction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ai || inFlight.current || result) return;
    const parsed = extractionInputSchema.safeParse({
      requestId: crypto.randomUUID(),
      notes,
    });
    if (!parsed.success || (!file && !parsed.data.notes)) {
      setError("Upload a resume or paste valid screening notes.");
      return;
    }

    const controller = new AbortController();
    inFlight.current = controller;
    setPending(true);
    setError("");
    try {
      let body: FormData | string = JSON.stringify(parsed.data);
      if (file) {
        const upload = new FormData();
        upload.set("file", file);
        upload.set("requestId", parsed.data.requestId);
        if (parsed.data.notes) upload.set("notes", parsed.data.notes);
        body = upload;
      }
      const response = await fetch("/api/extract", {
        method: "POST",
        signal: controller.signal,
        headers: file ? undefined : { "Content-Type": "application/json" },
        body,
      });
      const payload = extractionEnvelopeSchema.safeParse(await response.json());
      if (controller.signal.aborted) return;
      if (!payload.success) setError(unknownOutcome);
      else if ("error" in payload.data) setError(payload.data.error.message);
      else if (response.ok) setResult(payload.data.data);
      else setError(unknownOutcome);
    } catch {
      if (!controller.signal.aborted) setError(unknownOutcome);
    } finally {
      if (inFlight.current === controller) {
        inFlight.current = null;
        setPending(false);
      }
    }
  }

  return (
    <>
      <p className="mt-2 text-sm leading-6 text-muted">
        Extract and verify details for one candidate. Resume, notes, and edits
        are cleared when you leave the page.
      </p>
      <div className="mt-6 grid items-start gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <CandidateInput
          notes={notes}
          file={file}
          onFiles={chooseFiles}
          onRemove={() => {
            setFile(null);
            setError("");
          }}
          pending={pending}
          hasResult={Boolean(result)}
          ai={ai}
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
