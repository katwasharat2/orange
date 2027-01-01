import "server-only";

import { AiError } from "@/lib/ai/ai-errors";
import type { ModelRequest, OutputMode } from "@/lib/ai/model-provider";

// Providers expose different schema subsets. Domain limits are still checked by Zod.
export function portableResponseSchema(schema: Record<string, unknown>) {
  function project(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(project);
    if (!value || typeof value !== "object") return value;
    return Object.fromEntries(
      Object.entries(value)
        .filter(
          ([key]) =>
            ![
              "$schema",
              "minLength",
              "maxLength",
              "minItems",
              "maxItems",
            ].includes(key),
        )
        .map(([key, item]) => [key, project(item)]),
    );
  }

  return Object.fromEntries(
    Object.entries(schema)
      .filter(([key]) => key !== "$schema")
      .map(([key, value]) => [key, project(value)]),
  );
}

export function providerInstructions(request: ModelRequest, mode: OutputMode) {
  return mode === "schema"
    ? request.instructions
    : `${request.instructions}\nReturn one JSON object conforming to this schema:\n${JSON.stringify(request.responseSchema)}`;
}

const MAX_MODEL_TEXT_LENGTH = 64 * 1024;

export function parseModelOutput(
  text: string,
  validate?: ModelRequest["validateOutput"],
) {
  if (text.length > MAX_MODEL_TEXT_LENGTH)
    throw new AiError("INVALID_MODEL_OUTPUT");
  const body = text.trim();
  // Accept a single complete JSON fence, never partial JSON extracted from surrounding prose.
  const json = /^```(?:json)?\s*\n([\s\S]*)\n```$/iu.exec(body)?.[1] ?? body;
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    throw new AiError("INVALID_MODEL_OUTPUT");
  }
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    (validate && !validate(value))
  ) {
    throw new AiError("INVALID_MODEL_OUTPUT");
  }
  return value;
}
