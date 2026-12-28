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
import {
  InvalidModelOutputError,
  type ModelProvider,
  type ExtractionSources,
} from "@/lib/ai/model-provider";

import { readResumeText } from "@/lib/documents/document-reader";
import {
  MAX_DOCUMENT_TEXT_LENGTH,
  type ValidatedResume,
} from "@/lib/documents/upload-validation";

export const MODEL_TIMEOUT_MS = 20_000;

type Dependencies = {
  usage: ReturnType<typeof createUsageRepository>;
  provider: ModelProvider;
  timeoutMs?: number;
};

async function generateWithDeadline(
  provider: ModelProvider,
  sources: ExtractionSources,
  timeoutMs: number,
) {
  const controller = new AbortController();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timeout = setTimeout(() => {
      controller.abort();
      reject(new ExtractionError("PROVIDER_TIMEOUT"));
    }, timeoutMs);
  });
  try {
    return await Promise.race([
      provider.generate(
        {
          instructions: extractionInstructions,
          sources,
          responseSchema: extractionResponseSchema,
        },
        controller.signal,
      ),
      deadline,
    ]);
  } catch (error) {
    if (controller.signal.aborted)
      throw new ExtractionError("PROVIDER_TIMEOUT");
    if (error instanceof InvalidModelOutputError)
      throw new ExtractionError("INVALID_MODEL_OUTPUT");
    throw new ExtractionError("PROVIDER_UNAVAILABLE");
  } finally {
    clearTimeout(timeout);
  }
}

export async function extractCandidate(
  {
    userId,
    input,
  }: { userId: string; input: ExtractionInput & { resume?: ValidatedResume } },
  { provider, usage, timeoutMs = MODEL_TIMEOUT_MS }: Dependencies,
) {
  if (hasMultipleCandidateHeaders(input.notes))
    throw new ExtractionError("MULTIPLE_CANDIDATES");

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
    const output = await generateWithDeadline(provider, sources, timeoutMs);
    const parsed = modelExtractionSchema.safeParse(output);
    if (!parsed.success) throw new ExtractionError("INVALID_MODEL_OUTPUT");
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
