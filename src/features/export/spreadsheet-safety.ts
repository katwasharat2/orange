import type { CandidateValues } from "@/features/extraction/extraction.schema";
import type { TemplateColumn } from "@/features/templates/template.schema";

export type SpreadsheetCell = string | number | null;

export function spreadsheetRow(
  columns: TemplateColumn[],
  values: CandidateValues,
): SpreadsheetCell[] {
  return columns.map(({ field }) => {
    const value = field ? values[field] : null;
    return Array.isArray(value) ? value.join(", ") : value;
  });
}

function tsvCell(value: SpreadsheetCell) {
  if (typeof value !== "string") return String(value ?? "");

  const singleLine = value
    .replace(/[\t\r\n\u2028\u2029]+/gu, " ")
    .replace(/\p{Cc}/gu, "");
  const start = singleLine
    .normalize("NFKC")
    .replace(/^[\p{White_Space}\p{Cf}]+/u, "");
  // Guard formula triggers and text values that a spreadsheet might coerce to numbers.
  const needsText =
    /^[=+\-@"']/u.test(start) ||
    /^\d+(?:[.\/,\-]\d+)*(?:[eE][+-]?\d+)?%?\s*$/u.test(start);
  return needsText ? `'${singleLine}` : singleLine;
}

export function toTsv(
  columns: TemplateColumn[],
  rows: SpreadsheetCell[][],
  includeHeaders = true,
) {
  const table = includeHeaders
    ? [columns.map(({ header }) => header), ...rows]
    : rows;
  return table.map((row) => row.map(tsvCell).join("\t")).join("\n");
}
