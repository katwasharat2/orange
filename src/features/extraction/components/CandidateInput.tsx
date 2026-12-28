import type { FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { ResumeUpload } from "@/features/extraction/components/ResumeUpload";
import { MAX_NOTES_LENGTH } from "@/features/extraction/extraction.schema";

const sampleNotes = `Candidate: River Example
Current role: Frontend engineer
Skills: TypeScript, React
Total experience: 3 years 6 months
Current CTC: 12 LPA
Expected CTC: 16 LPA (screening notes)
Expected CTC: 18 LPA (follow-up message)
Official notice: 60 days
Might be released in 30 days`;

type CandidateInputProps = {
  notes: string;
  file: File | null;
  onFiles: (files: FileList) => void;
  onRemove: () => void;
  pending: boolean;
  hasResult: boolean;
  enabled: boolean;
  error: string;
  onChange: (notes: string) => void;
  onExtract: (event: FormEvent<HTMLFormElement>) => void;
  onClear: () => void;
};

export function CandidateInput({
  notes,
  file,
  onFiles,
  onRemove,
  pending,
  hasResult,
  enabled,
  error,
  onChange,
  onExtract,
  onClear,
}: CandidateInputProps) {
  return (
    <form
      onSubmit={onExtract}
      autoComplete="off"
      className="min-w-0 rounded-xl border border-border bg-card p-5 sm:p-6 lg:sticky lg:top-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h2 className="text-lg font-semibold">Candidate sources</h2>
        {!hasResult && (
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => onChange(sampleNotes)}
          >
            Use sample
          </Button>
        )}
      </div>
      <p
        id="candidate-notes-help"
        className="mt-2 text-sm leading-6 text-muted"
      >
        Upload an authorized resume or paste screening notes for one candidate.
        Resume text and notes are sent to Gemini as separate sources.
      </p>
      <ResumeUpload
        file={file}
        disabled={pending || hasResult}
        onFiles={onFiles}
        onRemove={onRemove}
      />
      <label
        htmlFor="candidate-notes"
        className="mt-4 block text-sm font-semibold"
      >
        Candidate notes{" "}
        <span className="font-normal text-muted">(optional with a resume)</span>
      </label>
      <textarea
        id="candidate-notes"
        value={notes}
        onChange={(event) => onChange(event.target.value)}
        maxLength={MAX_NOTES_LENGTH}
        readOnly={pending || hasResult}
        spellCheck={false}
        placeholder="Paste screening notes, an email, or a chat transcript."
        aria-describedby="candidate-notes-help candidate-notes-length"
        className="mt-2 min-h-36 w-full resize-y rounded-lg border border-border bg-background p-3 text-sm leading-6 text-foreground outline-none placeholder:text-muted focus-visible:ring-2 focus-visible:ring-ring lg:min-h-44"
      />
      <div
        className="mt-1 text-right text-xs tabular-nums text-muted"
        id="candidate-notes-length"
      >
        {notes.length.toLocaleString("en-US")} /{" "}
        {MAX_NOTES_LENGTH.toLocaleString("en-US")}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {hasResult ? (
          <Button variant="outline" onClick={onClear}>
            Clear workspace
          </Button>
        ) : (
          <Button
            type="submit"
            disabled={!enabled || pending || (!file && !notes.trim())}
          >
            {pending ? "Extracting…" : "Extract details"}
          </Button>
        )}
        {!hasResult && !pending && (file || notes) && (
          <Button variant="outline" onClick={onClear}>
            Clear workspace
          </Button>
        )}
      </div>
      {!enabled && (
        <p className="mt-3 text-sm text-muted">
          Extraction is unavailable until Gemini is configured.
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm leading-6 text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
