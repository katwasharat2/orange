import "server-only";

import {
  MAX_TEMPLATE_FILE_BYTES,
  XLSX_MIME,
} from "@/features/templates/template.schema";
import { ApiError } from "@/lib/http/api-error";
import { readBoundedBody, requestMediaType } from "@/lib/http/read-request";

export async function readTemplateUpload(request: Request) {
  if (requestMediaType(request) !== "multipart/form-data") {
    throw new ApiError(
      415,
      "UNSUPPORTED_MEDIA_TYPE",
      "Send one XLSX file in multipart form data.",
    );
  }

  const bytes = await readBoundedBody(
    request,
    MAX_TEMPLATE_FILE_BYTES + 16 * 1024,
  );
  let form: FormData;
  try {
    form = await new Response(bytes, {
      headers: { "Content-Type": request.headers.get("content-type") ?? "" },
    }).formData();
  } catch {
    throw new ApiError(
      400,
      "INVALID_UPLOAD",
      "The spreadsheet upload could not be read.",
    );
  }
  const fields = [...form.entries()];
  const file = form.get("file");
  if (fields.length !== 1 || !(file instanceof File)) {
    throw new ApiError(400, "INVALID_UPLOAD", "Choose one XLSX file.");
  }
  if (
    !/\.xlsx$/i.test(file.name) ||
    (file.type &&
      file.type !== XLSX_MIME &&
      file.type !== "application/octet-stream")
  ) {
    throw new ApiError(
      415,
      "UNSUPPORTED_MEDIA_TYPE",
      "Choose an XLSX spreadsheet.",
    );
  }
  if (file.size > MAX_TEMPLATE_FILE_BYTES) {
    throw new ApiError(
      413,
      "PAYLOAD_TOO_LARGE",
      "Choose an XLSX file no larger than 3 MB.",
    );
  }
  return Buffer.from(await file.arrayBuffer());
}
