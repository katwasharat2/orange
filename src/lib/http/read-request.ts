import "server-only";

import { z } from "zod";

import { ApiError } from "@/lib/http/api-error";

export function requestMediaType(request: Request) {
  return (request.headers.get("content-type") ?? "")
    .split(";")[0]
    .trim()
    .toLowerCase();
}

export async function readBoundedBody(request: Request, maxBytes: number) {
  const oversized = () =>
    new ApiError(413, "PAYLOAD_TOO_LARGE", "The request body is too large.");
  if (Number(request.headers.get("content-length")) > maxBytes)
    throw oversized();

  const buffer = new Uint8Array(maxBytes);
  const reader = request.body?.getReader();
  if (!reader) return buffer.subarray(0, 0);

  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (length + value.length > maxBytes) {
        void reader.cancel().catch(() => {});
        throw oversized();
      }
      buffer.set(value, length);
      length += value.length;
    }
  } finally {
    reader.releaseLock();
  }
  return buffer.subarray(0, length);
}

export function validateApiInput<T>(schema: z.ZodType<T>, input: unknown) {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ApiError(
      400,
      "INVALID_INPUT",
      "Check the submitted fields and try again.",
    );
  }
  return result.data;
}

export async function readJsonInput<T>(
  request: Request,
  schema: z.ZodType<T>,
  maxBytes: number,
) {
  if (requestMediaType(request) !== "application/json") {
    throw new ApiError(
      415,
      "UNSUPPORTED_MEDIA_TYPE",
      "Send the request as JSON.",
    );
  }
  const body = await readBoundedBody(request, maxBytes);
  let input: unknown;
  try {
    input = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body));
  } catch {
    throw new ApiError(
      400,
      "INVALID_INPUT",
      "The JSON request could not be read.",
    );
  }
  return validateApiInput(schema, input);
}
