import "server-only";

import ExcelJS from "exceljs";

import type { SpreadsheetCell } from "@/features/export/spreadsheet-safety";
import type { TemplateColumn } from "@/features/templates/template.schema";

export async function createXlsx(
  columns: TemplateColumn[],
  rows: SpreadsheetCell[][],
) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Candidates");
  const header = sheet.addRow(columns.map((column) => column.header));
  header.font = { bold: true };
  for (const [index, column] of columns.entries()) {
    sheet.getColumn(index + 1).width = Math.max(
      14,
      Math.min(38, column.header.length + 2),
    );
  }
  // ExcelJS represents formulas and hyperlinks as objects. Pass only literal cell values.
  for (const row of rows) sheet.addRow(row);
  return workbook.xlsx.writeBuffer();
}
