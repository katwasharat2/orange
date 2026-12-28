import ExcelJS from "exceljs";
import { describe, expect, it, vi } from "vitest";

import { extractionResultSchema } from "@/features/extraction/extraction.schema";
import { exportRequestSchema } from "@/features/export/export.schema";
import { spreadsheetRow, toTsv } from "@/features/export/spreadsheet-safety";
import { buildFollowUp } from "@/features/review/follow-up";
import {
  approvalMatches,
  evaluateReview,
  initialReview,
  updateReview,
} from "@/features/review/review.rules";
import {
  templateDraftSchema,
  type SavedTemplate,
} from "@/features/templates/template.schema";
import { createXlsx } from "@/lib/spreadsheets/xlsx-export";
import { syntheticCandidate } from "../fixtures/candidate-values";

vi.mock("server-only", () => ({}));

const configuredTemplate: SavedTemplate = {
  id: "828a25a5-1d7f-475d-b7a0-670f55c69d66",
  name: "Client tracker",
  revision: 1,
  columns: [
    { header: "Official notice", field: "noticePeriodDays", required: true },
    { header: "Candidate", field: "fullName", required: true },
    { header: "=Notes", field: "remarks", required: false },
    { header: "Client comment", field: null, required: false },
  ],
};

const extraction = extractionResultSchema.parse({
  candidateId: "85c37ff7-7d8d-4c1b-91f0-f72cf56d59ff",
  fields: {
    ...Object.fromEntries(
      Object.entries(syntheticCandidate).map(([key, value]) => [
        key,
        {
          value,
          status: value === null ? "missing" : "present",
          evidence:
            value === null
              ? []
              : [{ source: "notes", quote: "Synthetic candidate notes" }],
          reason: null,
        },
      ]),
    ),
    noticePeriodDays: {
      value: 0,
      status: "needs_review",
      evidence: [],
      reason: null,
    },
    remarks: {
      value: "Unconfirmed comment",
      status: "needs_review",
      evidence: [],
      reason: null,
    },
  },
});

describe("spreadsheet workflow", () => {
  it("preserves column order and rejects blank, duplicate, and required unmapped headers", () => {
    const data = {
      name: configuredTemplate.name,
      columns: configuredTemplate.columns,
    };
    expect(templateDraftSchema.parse(data).columns).toEqual(
      configuredTemplate.columns,
    );
    for (const column of [
      { header: "  ", field: null, required: false },
      { header: " OFFICIAL  NOTICE ", field: null, required: false },
      { header: "New column", field: null, required: true },
    ]) {
      expect(
        templateDraftSchema.safeParse({
          ...data,
          columns: [...data.columns, column],
        }).success,
      ).toBe(false);
    }
  });

  it("requires explicit confirmation for tentative required values and blanks unresolved optional values", () => {
    const initial = evaluateReview(
      extraction,
      initialReview,
      configuredTemplate.columns,
    );
    expect(initial.requiredFields).toEqual(["noticePeriodDays"]);
    expect(buildFollowUp(initial.requiredFields)).toContain(
      "Official notice (days)",
    );
    expect(initial.values?.remarks).toBeNull();

    const confirmed = updateReview(initialReview, {
      type: "confirm",
      field: "noticePeriodDays",
      confirmed: true,
    });
    const reviewed = evaluateReview(
      extraction,
      confirmed,
      configuredTemplate.columns,
    );
    expect(reviewed.requiredFields).toEqual([]);
    expect(reviewed.values?.noticePeriodDays).toBe(0);
    expect(reviewed.values?.remarks).toBeNull();
  });

  it("clears approval after an edit or template change and checks the saved template revision", () => {
    const approved = updateReview(initialReview, {
      type: "approve",
      template: configuredTemplate,
    });
    expect(approvalMatches(approved, configuredTemplate)).toBe(true);
    expect(
      approvalMatches(approved, { ...configuredTemplate, revision: 2 }),
    ).toBe(false);
    const edited = updateReview(approved, {
      type: "edit",
      field: "fullName",
      draft: "River Edited",
    });
    expect(approvalMatches(edited, configuredTemplate)).toBe(false);
    expect(
      approvalMatches(
        updateReview(approved, { type: "template" }),
        configuredTemplate,
      ),
    ).toBe(false);
  });

  it("rejects unapproved rows and mistyped canonical values at the export boundary", () => {
    const request = {
      templateId: configuredTemplate.id,
      templateRevision: 1,
      rows: [{ approved: true, values: syntheticCandidate }],
    };
    expect(exportRequestSchema.safeParse(request).success).toBe(true);
    expect(
      exportRequestSchema.safeParse({
        ...request,
        rows: [{ approved: false, values: syntheticCandidate }],
      }).success,
    ).toBe(false);
    expect(
      exportRequestSchema.safeParse({
        ...request,
        rows: [
          {
            approved: true,
            values: { ...syntheticCandidate, noticePeriodDays: "0" },
          },
        ],
      }).success,
    ).toBe(false);
  });

  it("reads back a real XLSX and keeps formula-looking headers and cells as literal text", async () => {
    const row = spreadsheetRow(configuredTemplate.columns, {
      ...syntheticCandidate,
      remarks: "+literal",
    });
    expect(row).toEqual([0, "River Example", "+literal", null]);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(
      await createXlsx(configuredTemplate.columns, [row]),
    );
    const sheet = workbook.worksheets[0];
    expect(sheet.getRow(1).values).toEqual([
      ,
      "Official notice",
      "Candidate",
      "=Notes",
      "Client comment",
    ]);
    expect(sheet.getRow(2).getCell(1).value).toBe(0);
    expect(sheet.getRow(2).getCell(3).value).toBe("+literal");
    expect(sheet.getRow(2).getCell(3).type).toBe(ExcelJS.ValueType.String);
    expect(sheet.getRow(2).getCell(4).value).toBeNull();
  });

  it("keeps TSV rectangular and guards formulas after whitespace or controls", () => {
    const text = toTsv(
      [
        { header: "  =label", field: "remarks", required: false },
        { header: "Phone", field: "phone", required: false },
      ],
      [["\u200B+literal\twith\nline", "00123456789"]],
    );
    const [headers, row] = text.split("\n");
    expect(headers).toBe("'  =label\tPhone");
    expect(row).toBe("'\u200B+literal with line\t'00123456789");
  });
});
