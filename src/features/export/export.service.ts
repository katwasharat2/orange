import "server-only";

import type { ExportRequest } from "@/features/export/export.schema";
import { spreadsheetRow, toTsv } from "@/features/export/spreadsheet-safety";
import { getMissingRequiredFields } from "@/features/review/review.rules";
import { createTemplateService } from "@/features/templates/template.service";
import { ApiError } from "@/lib/http/api-error";
import { createXlsx } from "@/lib/spreadsheets/xlsx-export";

export async function exportApprovedRows(
  ownerId: string,
  input: ExportRequest,
  templates = createTemplateService(),
) {
  const template = await templates.getTemplateForOwner(
    ownerId,
    input.templateId,
  );
  if (template.revision !== input.templateRevision) {
    throw new ApiError(
      409,
      "TEMPLATE_CHANGED",
      "The template changed. Refresh the template list and approve the row again.",
    );
  }
  const rows = input.rows.map(({ values }) => {
    if (getMissingRequiredFields(template.columns, values).length) {
      throw new ApiError(
        422,
        "REQUIRED_FIELDS_MISSING",
        "Every required template field needs a reviewed value.",
      );
    }
    return spreadsheetRow(template.columns, values);
  });

  if (input.format === "tsv")
    return {
      format: "tsv" as const,
      body: toTsv(template.columns, rows, input.includeHeaders),
    };
  return {
    format: "xlsx" as const,
    body: new Uint8Array(await createXlsx(template.columns, rows)),
  };
}
