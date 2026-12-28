import "server-only";

import {
  extractionInputSchema,
  MAX_EXTRACTION_BODY_BYTES,
  type ExtractionInput,
} from "@/features/extraction/extraction.schema";
import {
  MAX_RESUME_BYTES,
  type ValidatedResume,
  validateResumeUpload,
} from "@/lib/documents/upload-validation";
import { ApiError } from "@/lib/http/api-error";
import { readBoundedBody, requestMediaType } from "@/lib/http/read-request";

function invalidInput() {
  return new ApiError(
    400,
    "INVALID_INPUT",
    "The extraction request could not be read.",
  );
}

export async function readExtractionRequest(
  request: Request,
): Promise<ExtractionInput & { resume?: ValidatedResume }> {
  const contentType = request.headers.get("content-type") ?? "";
  const type = requestMediaType(request);
  const multipart = type === "multipart/form-data";

  if (type !== "application/json" && !multipart) {
    throw new ApiError(
      415,
      "UNSUPPORTED_MEDIA_TYPE",
      "Send candidate notes as JSON or use multipart form data for a resume.",
    );
  }

  const bytes = await readBoundedBody(
    request,
    MAX_EXTRACTION_BODY_BYTES + (multipart ? MAX_RESUME_BYTES : 0),
  );
  const body = new Response(bytes, {
    headers: { "content-type": contentType },
  });
  let input: unknown;
  let upload: File | undefined;
  try {
    if (!multipart) {
      input = await body.json();
    } else {
      const fields = [...(await body.formData()).entries()];
      if (new Set(fields.map(([name]) => name)).size !== fields.length) {
        throw new ApiError(
          400,
          "INVALID_INPUT",
          "Send each extraction field once, with at most one resume.",
        );
      }
      const { file, ...textFields } = Object.fromEntries(fields);
      if (
        (file !== undefined && !(file instanceof File)) ||
        Object.values(textFields).some((value) => typeof value !== "string")
      ) {
        throw new ApiError(
          400,
          "INVALID_INPUT",
          "Attach one resume with optional screening notes.",
        );
      }
      upload = file;
      input = textFields;
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw invalidInput();
  }
  if (!upload && bytes.length > MAX_EXTRACTION_BODY_BYTES) {
    throw new ApiError(
      413,
      "PAYLOAD_TOO_LARGE",
      "The request body is too large.",
    );
  }

  const result = extractionInputSchema.safeParse(input);
  if (!result.success) {
    const invalidFields = new Set(
      result.error.issues.map(({ path }) => path[0]),
    );
    const fieldErrors: Record<string, string[]> = {};
    if (invalidFields.has("notes"))
      fieldErrors.notes = [
        "Screening notes can contain up to 8,000 characters.",
      ];
    if (invalidFields.has("requestId"))
      fieldErrors.requestId = ["Supply a UUID for this extraction request."];
    throw new ApiError(
      400,
      "INVALID_INPUT",
      "Check the extraction request and try again.",
      fieldErrors,
    );
  }
  if (!upload && !result.data.notes) {
    throw new ApiError(
      400,
      "INVALID_INPUT",
      "Upload a resume or paste screening notes.",
      {
        notes: ["Add screening notes when no resume is attached."],
      },
    );
  }
  return upload
    ? { ...result.data, resume: await validateResumeUpload(upload) }
    : result.data;
}
