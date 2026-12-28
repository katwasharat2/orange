import ExcelJS from "exceljs";
import { expect, it, vi } from "vitest";

import { inspectTemplateHeaders } from "@/features/templates/template-inspection.service";

vi.mock("server-only", () => ({}));

async function workbookBytes(configure: (workbook: ExcelJS.Workbook) => void) {
  const workbook = new ExcelJS.Workbook();
  configure(workbook);
  return Buffer.from(new Uint8Array(await workbook.xlsx.writeBuffer()));
}

it("reads only the first row of the first worksheet and preserves column order", async () => {
  const bytes = await workbookBytes((book) => {
    const first = book.addWorksheet("First");
    first.addRow(["Expected pay", "Candidate", "Notes"]);
    first.addRow(["", "Ignored row"]);
    book.addWorksheet("Other").addRow(["Ignored worksheet"]);
  });
  await expect(inspectTemplateHeaders(bytes)).resolves.toEqual([
    "Expected pay",
    "Candidate",
    "Notes",
  ]);
});

it("rejects non-XLSX input and formula headers", async () => {
  await expect(
    inspectTemplateHeaders(Buffer.from("plain text")),
  ).rejects.toMatchObject({ status: 422 });
  const bytes = await workbookBytes((book) => {
    book
      .addWorksheet("First")
      .addRow([{ formula: "1+1", result: 2 }, "Candidate"]);
  });
  await expect(inspectTemplateHeaders(bytes)).rejects.toMatchObject({
    code: "UNREADABLE_WORKBOOK",
  });
});

it("rejects gaps, duplicate labels and too many headers", async () => {
  for (const headers of [
    ["Name", undefined, "Location"],
    ["Name", "  NAME  "],
    Array.from({ length: 31 }, (_, index) => `Header ${index}`),
  ]) {
    const bytes = await workbookBytes((book) =>
      book.addWorksheet("First").addRow(headers),
    );
    await expect(inspectTemplateHeaders(bytes)).rejects.toMatchObject({
      status: 422,
    });
  }
});
