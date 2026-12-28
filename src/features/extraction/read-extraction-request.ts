import "server-only";

import {
  extractionInputSchema,
  MAX_EXTRACTION_BODY_BYTES,
} from "@/features/extraction/extraction.schema";
import { ApiError } from "@/lib/http/api-error";

function payloadTooLarge() {
  return new ApiError(
    413,
    "PAYLOAD_TOO_LARGE",
    "The extraction request is too large.",
  );
}

async function readBody(request: Request) {
  if (
    Number(request.headers.get("content-length")) > MAX_EXTRACTION_BODY_BYTES
  ) {
    throw payloadTooLarge();
  }

  const buffer = new Uint8Array(MAX_EXTRACTION_BODY_BYTES);
  const reader = request.body?.getReader();
  let length = 0;
  if (reader) {
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        if (length + value.length > buffer.length) {
          void reader.cancel().catch(() => {});
          throw payloadTooLarge();
        }
        buffer.set(value, length);
        length += value.length;
      }
    } finally {
      reader.releaseLock();
    }
  }
  return buffer.subarray(0, length);
}

export async function readExtractionRequest(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  const type = contentType.split(";")[0].trim().toLowerCase();
  if (type !== "application/json" && type !== "multipart/form-data") {
    throw new ApiError(
      415,
      "UNSUPPORTED_MEDIA_TYPE",
      "Send candidate notes as JSON or multipart form data.",
    );
  }

  const bytes = await readBody(request);
  const body = new Response(bytes, {
    headers: { "content-type": contentType },
  });
  let input: unknown;
  try {
    if (type === "application/json") {
      input = await body.json();
    } else {
      const fields = [...(await body.formData()).entries()];
      if (fields.some(([, value]) => typeof value !== "string")) {
        throw new ApiError(
          415,
          "UNSUPPORTED_MEDIA_TYPE",
          "This extraction endpoint accepts pasted text.",
        );
      }
      if (new Set(fields.map(([name]) => name)).size !== fields.length) {
        throw new ApiError(
          400,
          "INVALID_INPUT",
          "Send each extraction field once.",
        );
      }
      input = Object.fromEntries(fields);
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(
      400,
      "INVALID_INPUT",
      "The extraction request could not be read.",
    );
  }

  const result = extractionInputSchema.safeParse(input);
  if (!result.success) {
    const invalidFields = new Set(
      result.error.issues.map(({ path }) => path[0]),
    );
    const fieldErrors: Record<string, string[]> = {};
    if (invalidFields.has("notes"))
      fieldErrors.notes = ["Paste 1 to 8,000 characters of candidate notes."];
    if (invalidFields.has("requestId"))
      fieldErrors.requestId = ["Supply a UUID for this extraction request."];
    throw new ApiError(
      400,
      "INVALID_INPUT",
      "Check the extraction request and try again.",
      fieldErrors,
    );
  }
  return result.data;
}
