import "server-only";

import { randomUUID } from "node:crypto";

import {
  hasMultipleCandidateHeaders,
  verifyCandidateEvidence,
} from "@/features/extraction/evidence";
import { ExtractionError } from "@/features/extraction/extraction-error";
import {
  extractionInstructions,
  extractionResponseSchema,
} from "@/features/extraction/extraction.prompt";
import {
  modelExtractionSchema,
  type ExtractionInput,
} from "@/features/extraction/extraction.schema";
import type { createUsageRepository } from "@/features/usage/usage.repository";
import { AiError } from "@/lib/ai/ai-errors";
import type { ModelProvider } from "@/lib/ai/model-provider";
import { readResumeText } from "@/lib/documents/document-reader";
import {
  MAX_DOCUMENT_TEXT_LENGTH,
  type ValidatedResume,
} from "@/lib/documents/upload-validation";

type Dependencies = {
  usage: ReturnType<typeof createUsageRepository>;
  provider: ModelProvider;
  signal?: AbortSignal;
};

export async function extractCandidate(
  {
    userId,
    input,
  }: { userId: string; input: ExtractionInput & { resume?: ValidatedResume } },
  { provider, usage, signal = new AbortController().signal }: Dependencies,
) {
  if (hasMultipleCandidateHeaders(input.notes))
    throw new ExtractionError("MULTIPLE_CANDIDATES");

  if (signal.aborted) throw new AiError("PROVIDER_CANCELLED");

  const reservation = await usage.reserve(userId, input.requestId);
  switch (reservation.status) {
    case "owner_missing":
      throw new ExtractionError("SESSION_ENDED");
    case "monthly_limit":
      throw new ExtractionError("MONTHLY_LIMIT");
    case "daily_limit":
      throw new ExtractionError("DAILY_LIMIT");
    case "duplicate":
      throw new ExtractionError(
        reservation.state === "RESERVED"
          ? "REQUEST_IN_PROGRESS"
          : "REQUEST_ALREADY_PROCESSED",
      );
  }

  let result;
  try {
    const { notes } = input;
    const resume = input.resume
      ? await readResumeText(input.resume)
      : undefined;
    if (resume && hasMultipleCandidateHeaders(resume)) {
      throw new ExtractionError("MULTIPLE_CANDIDATES");
    }
    if ((resume?.length ?? 0) + notes.length > MAX_DOCUMENT_TEXT_LENGTH) {
      throw new ExtractionError("SOURCE_TEXT_LIMIT");
    }

    const sources = { resume, notes };
    const output = await provider.generate(
      {
        instructions: extractionInstructions,
        sources,
        responseSchema: extractionResponseSchema,
        validateOutput: (value) =>
          modelExtractionSchema.safeParse(value).success,
      },
      signal,
    );
    const parsed = modelExtractionSchema.safeParse(output);
    if (!parsed.success) throw new AiError("INVALID_MODEL_OUTPUT");
    if (parsed.data.candidateCount === "multiple")
      throw new ExtractionError("MULTIPLE_CANDIDATES");
    if (parsed.data.candidateCount === "none")
      throw new ExtractionError("NO_CANDIDATE");

    result = verifyCandidateEvidence(randomUUID(), parsed.data, sources);
  } catch (error) {
    await usage.refund(userId, input.requestId);
    throw error;
  }

  // A database failure after a successful model call has an unknown commit outcome.
  await usage.complete(userId, input.requestId);
  return result;
}
