import {
  MAX_EVIDENCE_QUOTE_LENGTH,
  candidateValuesSchema,
  type CandidateFieldKey,
  type Evidence,
  type EvidenceSource,
} from "@/features/extraction/extraction.schema";
import {
  explicitEvidenceValues,
  normalizeEvidenceText,
} from "@/features/extraction/normalize-evidence";
import type { ExtractionSources } from "@/lib/ai/model-provider";

const textLabels: Partial<Record<CandidateFieldKey, RegExp>> = {
  fullName: /^(?:candidate|candidate name|full name)\s*:\s*(.+)$/i,
  email: /^email(?: address)?\s*:\s*(.+)$/i,
  phone: /^(?:phone|mobile)(?: number)?\s*:\s*(.+)$/i,
  location: /^(?:current )?location\s*:\s*(.+)$/i,
  currentCompany: /^current (?:company|employer)\s*:\s*(.+)$/i,
  currentDesignation: /^current (?:designation|job title|role)\s*:\s*(.+)$/i,
  preferredLocation: /^preferred location\s*:\s*(.+)$/i,
};

function sourceStatements(
  field: CandidateFieldKey,
  source: EvidenceSource,
  text: string,
) {
  const statements = new Map<string, Evidence>();
  for (const line of text.split(/\r?\n/)) {
    const quote = normalizeEvidenceText(line);
    if (!quote || quote.length > MAX_EVIDENCE_QUOTE_LENGTH) continue;
    const labeled = textLabels[field]?.exec(quote)?.[1];
    const values = labeled ? [labeled] : explicitEvidenceValues(field, quote);
    for (const value of values) {
      const parsed = candidateValuesSchema.shape[field].safeParse(value);
      if (!parsed.success || parsed.data === null) continue;
      const identity =
        field === "phone" && typeof value === "string"
          ? value.replace(/[^+\d]/g, "")
          : String(parsed.data).toLowerCase();
      if (!statements.has(identity))
        statements.set(identity, { source, quote });
    }
  }
  return statements;
}

export function findCrossSourceConflict(
  field: CandidateFieldKey,
  sources: ExtractionSources,
) {
  if (!sources.resume || !sources.notes) return [];
  const resume = sourceStatements(field, "resume", sources.resume);
  const notes = sourceStatements(field, "notes", sources.notes);
  if (!resume.size || !notes.size) return [];

  // A directly labeled disagreement still needs review when the provider cites only one source.
  if (
    resume.size === notes.size &&
    [...resume.keys()].every((value) => notes.has(value))
  )
    return [];
  return [...resume.values()]
    .slice(0, 4)
    .concat([...notes.values()].slice(0, 4));
}
