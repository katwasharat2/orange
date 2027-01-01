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
  content: z.array(z.object({ type: z.string(), text: z.string().optional() })),
  stop_reason: z.string().nullable().optional(),
  usage: z
    .object({
      input_tokens: z.number().int().nonnegative().optional(),
      output_tokens: z.number().int().nonnegative().optional(),
    })
    .optional(),
});

export function createAnthropicAdapter({
  apiKey,
  model,
  maxOutputTokens,
  outputMode,
}: AdapterOptions): ProviderAdapter {
  if (!apiKey) throw new AiError("INVALID_API_KEY");

  return async (request, signal) => {
    const raw = await providerJson(
      "https://api.anthropic.com/v1/messages",
      {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      {
        model,
        max_tokens: maxOutputTokens,
        system: providerInstructions(request, outputMode),
        messages: [{ role: "user", content: JSON.stringify(request.sources) }],
        output_config:
          outputMode === "schema"
            ? {
                format: {
                  type: "json_schema",
                  schema: portableResponseSchema(request.responseSchema),
                },
              }
            : undefined,
      },
      signal,
    );

    const parsed = responseSchema.safeParse(raw);
    if (parsed.data?.stop_reason === "refusal")
      throw new AiError("PROVIDER_REFUSED");
    const text = parsed.data?.content
      .filter(({ type }) => type === "text")
      .map(({ text }) => text)
      .join("");
    if (
      !text ||
      parsed.data?.stop_reason === "max_tokens" ||
      parsed.data?.stop_reason === "model_context_window_exceeded"
    ) {
      throw new AiError("INVALID_MODEL_OUTPUT");
    }
    return {
      text,
      inputTokens: parsed.data?.usage?.input_tokens,
      outputTokens: parsed.data?.usage?.output_tokens,
    };
  };
}
