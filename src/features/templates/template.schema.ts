import { z } from "zod";

import { candidateFieldKeySchema } from "@/features/extraction/extraction.schema";

export const MAX_TEMPLATE_JSON_BYTES = 32 * 1024;
export const MAX_TEMPLATE_COLUMNS = 30;
export const MAX_TEMPLATE_HEADER_LENGTH = 120;
export const MAX_TEMPLATE_NAME_LENGTH = 80;
export const MAX_TEMPLATE_FILE_BYTES = 3_000_000;
export const XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const nameSchema = z.string().trim().min(1).max(MAX_TEMPLATE_NAME_LENGTH);
const headerSchema = z
  .string()
  .trim()
  .min(1, "Enter a header for every column.")
  .max(MAX_TEMPLATE_HEADER_LENGTH);

function uniqueHeaders(headers: string[]) {
  return (
    new Set(
      headers.map((header) =>
        header.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase(),
      ),
    ).size === headers.length
  );
}

export const templateHeadersSchema = z
  .array(headerSchema)
  .min(1)
  .max(MAX_TEMPLATE_COLUMNS)
  .refine(uniqueHeaders, "Column headers must be unique.");

const columnSchema = z
  .strictObject({
    header: headerSchema,
    field: candidateFieldKeySchema.nullable(),
    required: z.boolean(),
  })
  .refine(
    ({ field, required }) => !required || field !== null,
    "Map every required column to a candidate field.",
  );

export const templateColumnsSchema = z
  .array(columnSchema)
  .min(1)
  .max(MAX_TEMPLATE_COLUMNS)
  .refine(
    (columns) => uniqueHeaders(columns.map(({ header }) => header)),
    "Column headers must be unique.",
  );

export const templateDraftSchema = z.strictObject({
  name: nameSchema,
  columns: templateColumnsSchema,
});
export const templatePatchSchema = templateDraftSchema
  .partial()
  .refine(
    ({ name, columns }) => name !== undefined || columns !== undefined,
    "Send at least one template change.",
  );

export const templateIdSchema = z.uuid();
export const templateRevisionSchema = z.number().int().positive();

export const savedTemplateSchema = templateDraftSchema.extend({
  id: templateIdSchema,
  revision: templateRevisionSchema,
});

export type TemplateColumn = z.infer<typeof columnSchema>;
export type TemplateDraft = z.infer<typeof templateDraftSchema>;
export type TemplatePatch = z.infer<typeof templatePatchSchema>;
export type SavedTemplate = z.infer<typeof savedTemplateSchema>;

export const recruitmentTemplate: TemplateDraft = {
  name: "Recruitment template",
  columns: [
    { header: "Candidate Name", field: "fullName", required: true },
    { header: "Email", field: "email", required: false },
    { header: "Phone", field: "phone", required: false },
    { header: "Current Location", field: "location", required: false },
    { header: "Current Company", field: "currentCompany", required: false },
    {
      header: "Total Experience (years)",
      field: "totalExperienceYears",
      required: false,
    },
    { header: "Current CTC (LPA)", field: "currentCtcLpa", required: false },
    { header: "Expected CTC (LPA)", field: "expectedCtcLpa", required: false },
    {
      header: "Official Notice (days)",
      field: "noticePeriodDays",
      required: false,
    },
  ],
};
