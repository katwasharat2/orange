import { findCrossSourceConflict } from "@/features/extraction/cross-source-conflicts";
import {
  candidateFieldKeySchema,
  candidateValuesSchema,
  extractionResultSchema,
  type CandidateFieldKey,
  type FieldFact,
  type Evidence,
  type EvidenceSource,
  type ModelExtraction,
} from "@/features/extraction/extraction.schema";
import {
  explicitEvidenceValues,
  hasLiteralEvidence,
  normalizeEvidenceText,
  requiresExplicitNormalization,
} from "@/features/extraction/normalize-evidence";

import type { ExtractionSources } from "@/lib/ai/model-provider";

const tentativeLanguage =
  /\b(?:tentative(?:ly)?|unconfirmed|not confirmed|might|could|possible|around|about|approx(?:imately)?|negotiable|maybe)\b/i;

function verifyField(
  field: CandidateFieldKey,
  proposed: ModelExtraction["facts"],
  sources: Record<EvidenceSource, string>,
  nameHeaders: Record<EvidenceSource, string[]>,
  crossSourceConflict: Evidence[],
): FieldFact {
  const evidenceByKey = new Map(
    crossSourceConflict.map((entry) => [JSON.stringify(entry), entry]),
  );
  const supported = new Map<string, NonNullable<FieldFact["value"]>>();
  const explicitValues = new Set<number | string>();
  const normalized = requiresExplicitNormalization(field);
  let uncertain = false;
  let conflict = false;
  let hasClaim = false;

  for (const fact of proposed) {
    if (fact.status === "missing" && fact.value === null && !fact.quotes.length)
      continue;
    hasClaim = true;
    const matched = fact.quotes
      .map(({ source, quote }) => ({
        source,
        quote: normalizeEvidenceText(quote),
      }))
      .filter(({ source, quote }) => quote && sources[source].includes(quote));
    for (const entry of matched)
      evidenceByKey.set(JSON.stringify(entry), entry);
    if (
      fact.status === "conflict" &&
      new Set(matched.map(({ quote }) => quote)).size > 1
    )
      conflict = true;
    if (fact.status !== "present" || matched.length !== fact.quotes.length)
      uncertain = true;

    const explicit = matched
      .flatMap(({ quote }) => explicitEvidenceValues(field, quote))
      .filter(
        (value) => candidateValuesSchema.shape[field].safeParse(value).success,
      );
    explicit.forEach((value) => explicitValues.add(value));

    const parsed = candidateValuesSchema.shape[field].safeParse(fact.value);
    if (!parsed.success || parsed.data === null) continue;

    const value = parsed.data;
    const strings = Array.isArray(value) ? value : [value];
    const groundedValue = normalized
      ? explicit.find((observed) =>
          typeof observed === "number" && typeof value === "number"
            ? Math.abs(observed - value) < 0.005
            : observed === value,
        )
      : strings.every(
            (part) =>
              typeof part === "string" &&
              matched.some(
                ({ source, quote }) =>
                  hasLiteralEvidence(field, part, [quote]) &&
                  (field !== "fullName" ||
                    !nameHeaders[source].length ||
                    hasLiteralEvidence(field, part, nameHeaders[source])),
              ),
          )
        ? value
        : undefined;

    if (groundedValue !== undefined) {
      const identity = Array.isArray(groundedValue)
        ? [...groundedValue].sort()
        : groundedValue;
      supported.set(JSON.stringify(identity), groundedValue);
    } else {
      uncertain = true;
    }
  }

  const evidence = [...evidenceByKey.values()];
  if (
    conflict ||
    crossSourceConflict.length ||
    supported.size > 1 ||
    explicitValues.size > 1
  ) {
    return {
      value: null,
      status: "conflict",
      evidence,
      reason:
        "The sources contain competing statements. Confirm the correct value.",
    };
  }
  if (!hasClaim)
    return { value: null, status: "missing", evidence: [], reason: null };

  const value = supported.values().next().value ?? null;
  if (value === null) {
    return {
      value,
      status: "needs_review",
      evidence,
      reason:
        "The source does not support a single exact value. Confirm it before use.",
    };
  }
  if (
    uncertain ||
    (normalized && evidence.some(({ quote }) => tentativeLanguage.test(quote)))
  ) {
    return {
      value,
      status: "needs_review",
      evidence,
      reason:
        "The source or interpretation is uncertain. Confirm the suggested value.",
    };
  }
  return { value, status: "present", evidence, reason: null };
}

export function verifyCandidateEvidence(
  candidateId: string,
  model: ModelExtraction,
  sources: ExtractionSources,
) {
  const normalized = {
    resume: normalizeEvidenceText(sources.resume ?? ""),
    notes: normalizeEvidenceText(sources.notes),
  };
  const nameHeaders = {
    resume: candidateNameHeaders(sources.resume ?? ""),
    notes: candidateNameHeaders(sources.notes),
  };
  const fields = extractionResultSchema.parse({
    candidateId,
    fields: Object.fromEntries(
      candidateFieldKeySchema.options.map((field) => [
        field,
        verifyField(
          field,
          model.facts.filter((fact) => fact.field === field),
          normalized,
          nameHeaders,
          findCrossSourceConflict(field, sources),
        ),
      ]),
    ),
  });

  const { noticePeriodDays, earliestJoiningDays } = fields.fields;
  if (
    noticePeriodDays.status === "present" &&
    earliestJoiningDays.status === "needs_review" &&
    earliestJoiningDays.value !== null &&
    noticePeriodDays.value !== earliestJoiningDays.value
  ) {
    noticePeriodDays.status = "needs_review";
    noticePeriodDays.reason =
      "The sources also mention a different, unconfirmed joining timeline.";
  }
  return fields;
}

function candidateNameHeaders(notes: string) {
  return Array.from(
    notes.matchAll(
      /^[\t ]*(?:candidate(?:[\t ]+\d+)?(?: name)?|full name)[\t ]*:[\t ]*([^\r\n]+)/gim,
    ),
    ([, name]) => normalizeEvidenceText(name).toLowerCase(),
  ).filter(Boolean);
}

export function hasMultipleCandidateHeaders(notes: string) {
  return new Set(candidateNameHeaders(notes)).size > 1;
}
