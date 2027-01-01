import "server-only";

import { z } from "zod";

import { AiError } from "@/lib/ai/ai-errors";
import type { AdapterOptions, ProviderAdapter } from "@/lib/ai/model-provider";
import { providerJson } from "@/lib/ai/providers/provider-http";
import {
  portableResponseSchema,
  providerInstructions,
} from "@/lib/ai/structured-output";

const responseSchema = z.object({
  message: z.object({ content: z.string() }),
  done: z.literal(true),
  done_reason: z.string().optional(),
  prompt_eval_count: z.number().int().nonnegative().optional(),
  eval_count: z.number().int().nonnegative().optional(),
});

export function createOllamaAdapter({
  baseUrl,
  model,
  maxOutputTokens,
  outputMode,
}: AdapterOptions): ProviderAdapter {
  if (!baseUrl) throw new AiError("INVALID_AI_CONFIG");

  return async (request, signal) => {
    const raw = await providerJson(
      `${baseUrl}/api/chat`,
      {},
      {
        model,
        messages: [
          {
            role: "system",
            content: providerInstructions(request, outputMode),
          },
          { role: "user", content: JSON.stringify(request.sources) },
        ],
        stream: false,
        format:
          outputMode === "schema"
            ? portableResponseSchema(request.responseSchema)
            : outputMode === "json"
              ? "json"
              : undefined,
        options: { num_predict: maxOutputTokens },
      },
      signal,
    );

    const parsed = responseSchema.safeParse(raw);
    if (
      parsed.data?.done_reason === "length" ||
      !parsed.data?.message.content
    ) {
      throw new AiError("INVALID_MODEL_OUTPUT");
    }
    return {
      text: parsed.data.message.content,
      inputTokens: parsed.data.prompt_eval_count,
      outputTokens: parsed.data.eval_count,
    };
  };
}
