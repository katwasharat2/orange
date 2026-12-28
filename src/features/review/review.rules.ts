import { candidateFields } from "@/features/extraction/candidate-fields";
import {
  candidateFieldKeySchema,
  candidateValuesSchema,
  type CandidateFieldKey,
  type CandidateValues,
  type ExtractionResult,
} from "@/features/extraction/extraction.schema";
import type {
  SavedTemplate,
  TemplateColumn,
} from "@/features/templates/template.schema";

export type ReviewState = {
  drafts: Partial<Record<CandidateFieldKey, string>>;
  confirmed: Partial<Record<CandidateFieldKey, boolean>>;
  approval: Pick<SavedTemplate, "id" | "revision"> | null;
};
type ReviewAction =
  | { type: "edit"; field: CandidateFieldKey; draft: string }
  | { type: "confirm"; field: CandidateFieldKey; confirmed: boolean }
  | { type: "template" }
  | { type: "approve"; template: SavedTemplate };

export const initialReview: ReviewState = {
  drafts: {},
  confirmed: {},
  approval: null,
};

export function updateReview(
  state: ReviewState,
  action: ReviewAction,
): ReviewState {
  switch (action.type) {
    case "edit":
      return {
        drafts: { ...state.drafts, [action.field]: action.draft },
        confirmed: { ...state.confirmed, [action.field]: false },
        approval: null,
      };
    case "confirm":
      return {
        ...state,
        confirmed: { ...state.confirmed, [action.field]: action.confirmed },
        approval: null,
      };
    case "template":
      return { ...state, approval: null };
    case "approve":
      return {
        ...state,
        approval: {
          id: action.template.id,
          revision: action.template.revision,
        },
      };
  }
}

export function approvalMatches(
  state: ReviewState,
  template: SavedTemplate | undefined,
) {
  return Boolean(
    template &&
    state.approval?.id === template.id &&
    state.approval.revision === template.revision,
  );
}

export function toReviewInput(value: CandidateValues[CandidateFieldKey]) {
  return Array.isArray(value) ? value.join(", ") : String(value ?? "");
}

export function parseReviewDraft(field: CandidateFieldKey, draft: string) {
  const input = candidateFields[field].input;
  const trimmed = draft.trim();
  let value: unknown = trimmed || null;
  if (trimmed && input === "number") {
    value = /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(trimmed)
      ? Number(trimmed)
      : undefined;
  }
  if (trimmed && input === "skills")
    value = trimmed
      .split(",")
      .map((skill) => skill.trim())
      .filter(Boolean);
  return candidateValuesSchema.shape[field].safeParse(value);
}

export function getMissingRequiredFields(
  columns: TemplateColumn[],
  values: CandidateValues,
) {
  const missing = new Set<CandidateFieldKey>();
  for (const { field, required } of columns) {
    if (field && required && values[field] === null) missing.add(field);
  }
  return [...missing];
}

export function evaluateReview(
  extraction: ExtractionResult,
  state: ReviewState,
  columns: TemplateColumn[],
) {
  const invalidFields: CandidateFieldKey[] = [];
  const entries = candidateFieldKeySchema.options.map((field) => {
    const fact = extraction.fields[field];
    const draft = state.drafts[field];
    const parsed =
      draft === undefined
        ? candidateValuesSchema.shape[field].safeParse(fact.value)
        : parseReviewDraft(field, draft);
    if (!parsed.success) invalidFields.push(field);
    const resolved = fact.status === "present" || state.confirmed[field];
    return [field, parsed.success && resolved ? parsed.data : null];
  });
  const values = candidateValuesSchema.parse(Object.fromEntries(entries));
  return {
    values,
    invalidFields,
    requiredFields: getMissingRequiredFields(columns, values),
  };
}
