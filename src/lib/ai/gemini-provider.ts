import "server-only";

import { GoogleGenAI } from "@google/genai";

import {
  InvalidModelOutputError,
  type ModelProvider,
} from "@/lib/ai/model-provider";

const MAX_OUTPUT_TOKENS = 4096;
const MAX_RESPONSE_CHARACTERS = 64 * 1024;

export function createGeminiProvider({
  apiKey,
  model,
}: {
  apiKey: string;
  model: string;
}): ModelProvider {
  const client = new GoogleGenAI({
    apiKey,
    vertexai: false,
    httpOptions: { retryOptions: { attempts: 1 } },
  });

  return {
    async generate({ instructions, source, responseSchema }, signal) {
      const response = await client.models.generateContent({
        model,
        contents: JSON.stringify({ notes: source }),
        config: {
          systemInstruction: instructions,
          responseMimeType: "application/json",
          responseJsonSchema: responseSchema,
          maxOutputTokens: MAX_OUTPUT_TOKENS,
          abortSignal: signal,
        },
      });
      const text = response.text;
      if (
        !text ||
        text.length > MAX_RESPONSE_CHARACTERS ||
        response.candidates?.[0]?.finishReason === "MAX_TOKENS"
      ) {
        throw new InvalidModelOutputError();
      }
      try {
        const result: unknown = JSON.parse(text);
        return result;
      } catch {
        throw new InvalidModelOutputError();
      }
    },
  };
}
