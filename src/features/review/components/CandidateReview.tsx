"use client";

import { useReducer, useState } from "react";

import { Button } from "@/components/ui/Button";
import { ExportActions } from "@/features/export/components/ExportActions";
import { SpreadsheetPreview } from "@/features/export/components/SpreadsheetPreview";
import { spreadsheetRow } from "@/features/export/spreadsheet-safety";
import { candidateFields } from "@/features/extraction/candidate-fields";
import { FollowUpMessage } from "@/features/review/components/FollowUpMessage";
import {
  approvalMatches,
  evaluateReview,
  initialReview,
  parseReviewDraft,
  toReviewInput,
  updateReview,
} from "@/features/review/review.rules";
import { TemplatePicker } from "@/features/templates/components/TemplatePicker";
import { useTemplates } from "@/features/templates/use-templates";

import {
  candidateFieldKeySchema,
  type CandidateFieldKey,
  type ExtractionResult,
  type FieldFact,
} from "@/features/extraction/extraction.schema";
import { cn } from "@/lib/utils";

const statuses = {
  present: { label: "Found", style: "bg-emerald-50 text-emerald-800" },
  missing: { label: "Missing", style: "bg-stone-100 text-stone-700" },
  needs_review: { label: "Needs review", style: "bg-amber-100 text-amber-900" },
  conflict: { label: "Conflict", style: "bg-red-50 text-red-800" },
};

function ReviewField({
  field,
  fact,
  draft,
  confirmed,
  required,
  onEdit,
  onConfirm,
}: {
  field: CandidateFieldKey;
  fact: FieldFact;
  draft?: string;
  confirmed: boolean;
  required: boolean;
  onEdit: (value: string) => void;
  onConfirm: (confirmed: boolean) => void;
}) {
  const { label, input } = candidateFields[field];
  const original = toReviewInput(fact.value);
  const inputValue = draft ?? original;
  const [touched, setTouched] = useState(false);
  const edited = draft !== undefined && draft !== original;
  const parsed = parseReviewDraft(field, inputValue);
  const invalid = touched && !parsed.success;
  const canConfirm =
    fact.status !== "present" && parsed.success && parsed.data !== null;
  const status = statuses[fact.status];
  const inputClass =
    "mt-2 w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive";

  const inputProps = {
    id: `review-${field}`,
    value: inputValue,
    autoComplete: "off",
    spellCheck: false,
    onBlur: () => setTouched(true),
    "aria-invalid": invalid || undefined,
    "aria-describedby":
      [fact.reason && `reason-${field}`, invalid && `error-${field}`]
        .filter(Boolean)
        .join(" ") || undefined,
    className: inputClass,
  };

  return (
    <li className="min-w-0 border-t border-border py-4 first:border-0 first:pt-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={inputProps.id} className="text-sm font-semibold">
          {label}
          {required && (
            <span className="ml-1 text-xs font-normal text-muted">
              (required)
            </span>
          )}
        </label>
        <div className="flex flex-wrap gap-1.5">
          {edited && (
            <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-primary">
              Edited
            </span>
          )}
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-xs font-medium",
              status.style,
            )}
          >
            {status.label}
          </span>
        </div>
      </div>
      {input === "long" ? (
        <textarea
          {...inputProps}
          rows={2}
          onChange={(event) => onEdit(event.target.value)}
        />
      ) : (
        <input
          {...inputProps}
          type={
            input === "skills" || input === "number"
              ? "text"
              : (input ?? "text")
          }
          inputMode={input === "number" ? "decimal" : undefined}
          placeholder={
            input === "skills" ? "Separate skills with commas" : undefined
          }
          onChange={(event) => onEdit(event.target.value)}
        />
      )}
      {canConfirm && (
        <label className="mt-2 inline-flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={confirmed}
            aria-label={`Confirm ${label}`}
            onChange={(event) => onConfirm(event.target.checked)}
          />
          Confirm this value
        </label>
      )}
      {invalid && (
        <p id={`error-${field}`} className="mt-2 text-xs text-destructive">
          Enter a valid value for {label.toLowerCase()}.
        </p>
      )}
      {fact.reason && (
        <p id={`reason-${field}`} className="mt-2 text-xs leading-5 text-muted">
          {fact.reason}
        </p>
      )}
      {fact.evidence.length > 0 && (
        <details
          open={fact.status === "conflict" || undefined}
          className="mt-2"
        >
          <summary className="w-fit cursor-pointer rounded-sm text-xs font-semibold text-primary focus-visible:outline-2 focus-visible:outline-ring">
            {fact.evidence.length === 1
              ? "Source evidence"
              : `${fact.evidence.length} source excerpts`}
          </summary>
          <ul className="mt-2 space-y-2">
            {fact.evidence.map(({ source, quote }) => (
              <li
                key={`${source}:${quote}`}
                className="border-l-2 border-border pl-3 text-xs leading-5 break-words text-muted"
              >
                <span className="mb-1 block font-semibold text-foreground">
                  {source === "resume" ? "Resume" : "Screening notes"}
                </span>
                <q>{quote}</q>
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}

function ReviewedDetails({ result }: { result: ExtractionResult }) {
  const [review, dispatch] = useReducer(updateReview, initialReview);
  const [selectedId, setSelectedId] = useState<string>();
  const { templates, loading, error, refresh } = useTemplates();
  const template =
    templates.find(({ id }) => id === selectedId) ?? templates[0];
  const columns = template?.columns ?? [];
  const evaluated = evaluateReview(result, review, columns);
  const ready = Boolean(
    template &&
    !loading &&
    !error &&
    !evaluated.requiredFields.length &&
    !evaluated.invalidFields.length,
  );
  const approved = ready && approvalMatches(review, template);
  const counts = Object.values(result.fields).reduce(
    (counts, fact) => {
      counts[fact.status] += 1;
      return counts;
    },
    { present: 0, needs_review: 0, conflict: 0, missing: 0 },
  );

  return (
    <>
      <p role="status" className="mt-2 text-sm text-muted">
        {counts.present} found · {counts.needs_review + counts.conflict} need
        review · {counts.missing} missing
      </p>
      <TemplatePicker
        templates={templates}
        loading={loading}
        error={error}
        selectedId={template?.id}
        onChange={(id) => {
          setSelectedId(id);
          dispatch({ type: "template" });
        }}
        onRefresh={() => {
          dispatch({ type: "template" });
          refresh();
        }}
      />
      {template && (
        <div className="mt-4">
          <h3 className="text-sm font-semibold">Spreadsheet preview</h3>
          <SpreadsheetPreview
            label="Candidate spreadsheet preview"
            columns={columns}
            row={spreadsheetRow(columns, evaluated.values)}
          />
          {evaluated.requiredFields.length > 0 && (
            <p className="mt-3 text-sm text-destructive">
              Confirm required fields:{" "}
              {evaluated.requiredFields
                .map((field) => candidateFields[field].label)
                .join(", ")}
              .
            </p>
          )}
          {evaluated.invalidFields.length > 0 && (
            <p className="mt-2 text-sm text-destructive">
              Correct invalid values before approving.
            </p>
          )}
          <FollowUpMessage
            key={evaluated.requiredFields.join(",")}
            fields={evaluated.requiredFields}
          />
          <p className="mt-3 text-xs leading-5 text-muted">
            Unconfirmed optional values are left blank. Edits and template
            changes clear approval.
          </p>
          <Button
            className="mt-2"
            disabled={!ready || approved}
            onClick={() => {
              if (ready) dispatch({ type: "approve", template });
            }}
          >
            {approved ? "Candidate approved" : "Approve candidate"}
          </Button>
          <ExportActions
            key={
              approved ? `${template.id}-${template.revision}` : "unapproved"
            }
            approved={
              approved
                ? {
                    templateId: template.id,
                    templateRevision: template.revision,
                    rows: [{ approved: true, values: evaluated.values }],
                  }
                : null
            }
          />
        </div>
      )}
      <ul className="mt-6">
        {candidateFieldKeySchema.options.map((field) => (
          <ReviewField
            key={field}
            field={field}
            fact={result.fields[field]}
            draft={review.drafts[field]}
            confirmed={Boolean(review.confirmed[field])}
            required={columns.some(
              (column) => column.field === field && column.required,
            )}
            onEdit={(draft) => dispatch({ type: "edit", field, draft })}
            onConfirm={(confirmed) =>
              dispatch({ type: "confirm", field, confirmed })
            }
          />
        ))}
      </ul>
    </>
  );
}

export function CandidateReview({
  result,
  pending,
}: {
  result: ExtractionResult | null;
  pending: boolean;
}) {
  return (
    <section
      aria-labelledby="review-title"
      aria-busy={pending}
      className="min-w-0 rounded-xl border border-border bg-card p-5 sm:p-6"
    >
      <h2 id="review-title" className="text-lg font-semibold">
        Review details
      </h2>
      {result ? (
        <ReviewedDetails result={result} />
      ) : (
        <div className="mt-4 rounded-lg border border-dashed border-border bg-background px-4 py-8 text-sm leading-6 text-muted">
          {pending
            ? "Checking the notes for candidate details…"
            : "Extract candidate details to review suggested values and their source evidence."}
        </div>
      )}
    </section>
  );
}
