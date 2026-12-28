import "server-only";

import {
  extractionInputSchema,
  MAX_EXTRACTION_BODY_BYTES,
} from "@/features/extraction/extraction.schema";
import { ApiError } from "@/lib/http/api-error";
import { readBoundedBody, requestMediaType } from "@/lib/http/read-request";

export async function readExtractionRequest(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  const type = requestMediaType(request);
  if (type !== "application/json" && type !== "multipart/form-data") {
    throw new ApiError(
      415,
      "UNSUPPORTED_MEDIA_TYPE",
      "Send candidate notes as JSON or multipart form data.",
    );
  }

  const bytes = await readBoundedBody(request, MAX_EXTRACTION_BODY_BYTES);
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
