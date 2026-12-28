"use client";

import { useState } from "react";

import {
  candidateFieldKeySchema,
  candidateValuesSchema,
  type CandidateFieldKey,
  type ExtractionResult,
  type FieldFact,
} from "@/features/extraction/extraction.schema";
import { cn } from "@/lib/utils";

const fields: Record<
  CandidateFieldKey,
  {
    label: string;
    input?: "email" | "tel" | "number" | "date" | "skills" | "long";
  }
> = {
  fullName: { label: "Full name" },
  email: { label: "Email", input: "email" },
  phone: { label: "Phone", input: "tel" },
  location: { label: "Current location" },
  totalExperienceYears: { label: "Total experience (years)", input: "number" },
  skills: { label: "Skills", input: "skills" },
  currentCompany: { label: "Current company" },
  currentDesignation: { label: "Current designation" },
  currentCtcLpa: { label: "Current CTC (LPA)", input: "number" },
  expectedCtcLpa: { label: "Expected CTC (LPA)", input: "number" },
  noticePeriodDays: { label: "Official notice (days)", input: "number" },
  earliestJoiningDays: { label: "Earliest joining (days)", input: "number" },
  lastWorkingDate: { label: "Last working date", input: "date" },
  preferredLocation: { label: "Preferred location" },
  remarks: { label: "Remarks", input: "long" },
};

const statuses = {
  present: { label: "Found", style: "bg-emerald-50 text-emerald-800" },
  missing: { label: "Missing", style: "bg-stone-100 text-stone-700" },
  needs_review: { label: "Needs review", style: "bg-amber-100 text-amber-900" },
  conflict: { label: "Conflict", style: "bg-red-50 text-red-800" },
};

function toInputValue(value: FieldFact["value"]) {
  return Array.isArray(value)
    ? value.join(", ")
    : value === null
      ? ""
      : String(value);
}

function validDraft(field: CandidateFieldKey, value: string) {
  const kind = fields[field].input;
  const trimmed = value.trim();
  let parsed: unknown = trimmed || null;
  if (trimmed && kind === "number") parsed = Number(trimmed);
  if (trimmed && kind === "skills")
    parsed = trimmed
      .split(",")
      .map((skill) => skill.trim())
      .filter(Boolean);
  return candidateValuesSchema.shape[field].safeParse(parsed).success;
}

function ReviewField({
  field,
  fact,
}: {
  field: CandidateFieldKey;
  fact: FieldFact;
}) {
  const { label, input } = fields[field];
  const original = toInputValue(fact.value);
  const [draft, setDraft] = useState(original);
  const [touched, setTouched] = useState(false);
  const edited = draft !== original;
  const invalid = touched && !validDraft(field, draft);
  const status = statuses[fact.status];
  const inputClass =
    "mt-2 w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive";

  const inputProps = {
    id: `review-${field}`,
    value: draft,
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
          onChange={(event) => setDraft(event.target.value)}
        />
      ) : (
        <input
          {...inputProps}
          type={input === "skills" ? "text" : (input ?? "text")}
          step={input === "number" ? "any" : undefined}
          placeholder={
            input === "skills" ? "Separate skills with commas" : undefined
          }
          onChange={(event) => setDraft(event.target.value)}
        />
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
            {fact.evidence.map(({ quote }) => (
              <li
                key={quote}
                className="border-l-2 border-border pl-3 text-xs leading-5 break-words text-muted"
              >
                <q>{quote}</q>
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}

export function CandidateReview({
  result,
  pending,
}: {
  result: ExtractionResult | null;
  pending: boolean;
}) {
  const counts =
    result &&
    Object.values(result.fields).reduce(
      (counts, fact) => {
        counts[fact.status] += 1;
        return counts;
      },
      { present: 0, needs_review: 0, conflict: 0, missing: 0 },
    );

  return (
    <section
      aria-labelledby="review-title"
      aria-busy={pending}
      className="min-w-0 rounded-xl border border-border bg-card p-5 sm:p-6"
    >
      <h2 id="review-title" className="text-lg font-semibold">
        Review details
      </h2>
      {result && counts ? (
        <>
          <p role="status" className="mt-2 text-sm text-muted">
            {counts.present} found · {counts.needs_review + counts.conflict}{" "}
            need review · {counts.missing} missing
          </p>
          <ul className="mt-5">
            {candidateFieldKeySchema.options.map((field) => (
              <ReviewField
                key={field}
                field={field}
                fact={result.fields[field]}
              />
            ))}
          </ul>
        </>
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
