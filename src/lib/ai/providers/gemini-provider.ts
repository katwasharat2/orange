import "server-only";

import { GoogleGenAI } from "@google/genai";

import { AiError } from "@/lib/ai/ai-errors";
import type { AdapterOptions, ProviderAdapter } from "@/lib/ai/model-provider";
import { fetchProvider } from "@/lib/ai/providers/provider-http";
import {
  portableResponseSchema,
  providerInstructions,
} from "@/lib/ai/structured-output";

const refusalReasons = new Set([
  "SAFETY",
  "RECITATION",
  "BLOCKLIST",
  "PROHIBITED_CONTENT",
  "SPII",
  "IMAGE_SAFETY",
  "IMAGE_PROHIBITED_CONTENT",
  "MODEL_ARMOR",
]);

export function createGeminiAdapter({
  apiKey,
  model,
  maxOutputTokens,
  outputMode,
}: AdapterOptions): ProviderAdapter {
  if (!apiKey) throw new AiError("INVALID_API_KEY");
  const client = new GoogleGenAI({
    apiKey,
    vertexai: false,
    httpOptions: {
      baseUrl: "https://generativelanguage.googleapis.com",
      retryOptions: { attempts: 1 },
      fetch: fetchProvider,
    },
  });

  return async (request, signal) => {
    try {
      const response = await client.models.generateContent({
        model,
        contents: JSON.stringify(request.sources),
        config: {
          systemInstruction: providerInstructions(request, outputMode),
          responseMimeType:
            outputMode === "prompt" ? undefined : "application/json",
          responseJsonSchema:
            outputMode === "schema"
              ? portableResponseSchema(request.responseSchema)
              : undefined,
          maxOutputTokens,
          abortSignal: signal,
        },
      });
      const finish = response.candidates?.[0]?.finishReason;
      const blocked = response.promptFeedback?.blockReason;
      if (
        (blocked && blocked !== "BLOCKED_REASON_UNSPECIFIED") ||
        (finish && refusalReasons.has(finish))
      ) {
        throw new AiError("PROVIDER_REFUSED");
      }
      if (
        finish &&
        finish !== "STOP" &&
        finish !== "FINISH_REASON_UNSPECIFIED"
      ) {
        throw new AiError("INVALID_MODEL_OUTPUT");
      }
      const text = response.candidates?.[0]?.content?.parts
        ?.filter((part) => !part.thought)
        .map((part) => part.text ?? "")
        .join("");
      if (!text) throw new AiError("INVALID_MODEL_OUTPUT");

      return {
        text,
        inputTokens: response.usageMetadata?.promptTokenCount,
        outputTokens:
          response.usageMetadata?.candidatesTokenCount !== undefined ||
          response.usageMetadata?.thoughtsTokenCount !== undefined
            ? (response.usageMetadata.candidatesTokenCount ?? 0) +
              (response.usageMetadata.thoughtsTokenCount ?? 0)
            : undefined,
      };
    } catch (error) {
      if (signal.aborted) throw signal.reason;
      if (error instanceof AiError) throw error;
      if (error instanceof SyntaxError)
        throw new AiError("INVALID_MODEL_OUTPUT");
      throw new AiError("PROVIDER_UNAVAILABLE", { transient: false });
    }
  };
}
