import "server-only";

import { templateHeadersSchema } from "@/features/templates/template.schema";
import { ApiError } from "@/lib/http/api-error";
import { validateXlsxArchive } from "@/lib/spreadsheets/xlsx-archive";
import { readXlsxHeaders } from "@/lib/spreadsheets/xlsx-inspection";

export async function inspectTemplateHeaders(bytes: Buffer) {
  let raw: unknown;
  try {
    await validateXlsxArchive(bytes);
    raw = await readXlsxHeaders(bytes);
  } catch {
    throw new ApiError(
      422,
      "UNREADABLE_WORKBOOK",
      "Use a readable XLSX with text headers in the first row of its first worksheet.",
    );
  }

  const headers = templateHeadersSchema.safeParse(raw);
  if (!headers.success) {
    throw new ApiError(
      422,
      "INVALID_HEADERS",
      "The first row must contain 1 to 30 unique text headers with no empty gaps.",
    );
  }
  return headers.data;
}
