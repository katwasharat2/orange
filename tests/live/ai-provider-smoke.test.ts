import "dotenv/config";

import { expect, it, vi } from "vitest";

import { verifyCandidateEvidence } from "@/features/extraction/evidence";
import {
  extractionInstructions,
  extractionResponseSchema,
} from "@/features/extraction/extraction.prompt";
import { modelExtractionSchema } from "@/features/extraction/extraction.schema";
import { createModelProvider } from "@/lib/ai/provider-factory";

vi.mock("server-only", () => ({}));

it.skipIf(process.env.AI_LIVE_SMOKE !== "1")(
  "extracts a synthetic candidate from the configured primary provider",
  async () => {
    const sources = {
      notes:
        "Candidate: River Example\nEmail: river@example.test\nOfficial notice: 30 days",
    };
    const provider = createModelProvider({
      ...process.env,
      AI_FALLBACK_ENABLED: "false",
      AI_MAX_RETRIES: "0",
    });
    const response = await provider.generate(
      {
        instructions: extractionInstructions,
        sources,
        responseSchema: extractionResponseSchema,
        validateOutput: (value) =>
          modelExtractionSchema.safeParse(value).success,
      },
      new AbortController().signal,
    );
    const result = verifyCandidateEvidence(
      "synthetic-smoke",
      modelExtractionSchema.parse(response),
      sources,
    );
    expect(result.fields.fullName.value).toBe("River Example");
    expect(result.fields.email.value).toBe("river@example.test");
    expect(result.fields.noticePeriodDays.value).toBe(30);
  },
  30_000,
);
