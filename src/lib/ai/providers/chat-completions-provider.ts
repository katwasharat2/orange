import "server-only";

import { z } from "zod";

import { AiError } from "@/lib/ai/ai-errors";
import type { AdapterOptions, ProviderAdapter } from "@/lib/ai/model-provider";
import { providerJson } from "@/lib/ai/providers/provider-http";
import {
  portableResponseSchema,
  providerInstructions,
} from "@/lib/ai/structured-output";

export type ChatEndpoint = {
  url: string;
  tokenParameter: "max_tokens" | "max_completion_tokens";
  parameters?: Record<string, unknown>;
};

const responseSchema = z.object({
  choices: z.array(
    z.object({
      finish_reason: z.string().nullable().optional(),
      message: z.object({
        content: z
          .union([
            z.string(),
            z.array(
              z.object({ type: z.string(), text: z.string().optional() }),
            ),
          ])
          .nullable()
          .optional(),
        refusal: z.string().nullable().optional(),
      }),
    }),
  ),
  usage: z
    .object({
      prompt_tokens: z.number().int().nonnegative().optional(),
      completion_tokens: z.number().int().nonnegative().optional(),
    })
    .nullable()
    .optional(),
});

export function createChatCompletionsAdapter(
  endpoint: ChatEndpoint,
  config: AdapterOptions,
): ProviderAdapter {
  const { apiKey, model, outputMode, maxOutputTokens } = config;
  if (!apiKey) throw new AiError("INVALID_API_KEY");

  return async (request, signal) => {
    const responseFormat =
      outputMode === "schema"
        ? {
            type: "json_schema",
            json_schema: {
              name: "candidate_extraction",
              strict: true,
              schema: portableResponseSchema(request.responseSchema),
            },
          }
        : outputMode === "json"
          ? { type: "json_object" }
          : undefined;

    const raw = await providerJson(
      endpoint.url,
      { Authorization: `Bearer ${apiKey}` },
      {
        ...endpoint.parameters,
        model,
        messages: [
          {
            role: "system",
            content: providerInstructions(request, outputMode),
          },
          { role: "user", content: JSON.stringify(request.sources) },
        ],
        [endpoint.tokenParameter]: maxOutputTokens,
        response_format: responseFormat,
        stream: false,
      },
      signal,
    );

    const parsed = responseSchema.safeParse(raw);
    const choice = parsed.data?.choices[0];
    if (choice?.message.refusal || choice?.finish_reason === "content_filter") {
      throw new AiError("PROVIDER_REFUSED");
    }
    const content = choice?.message.content;
    const text = Array.isArray(content)
      ? content
          .filter((chunk) => chunk.type === "text")
          .map((chunk) => chunk.text)
          .join("")
      : content;
    if (
      !text ||
      choice?.finish_reason === "length" ||
      choice?.finish_reason === "tool_calls"
    ) {
      throw new AiError("INVALID_MODEL_OUTPUT");
    }
    return {
      text,
      inputTokens: parsed.data?.usage?.prompt_tokens,
      outputTokens: parsed.data?.usage?.completion_tokens,
    };
  };
}
