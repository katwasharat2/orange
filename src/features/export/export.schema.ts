import { z } from "zod";

import { candidateValuesSchema } from "@/features/extraction/extraction.schema";
import {
  templateIdSchema,
  templateRevisionSchema,
} from "@/features/templates/template.schema";

export const MAX_EXPORT_ROWS = 20;
export const EXPORT_FILENAME = "rowready-candidates.xlsx";

export const exportRequestSchema = z.strictObject({
  templateId: templateIdSchema,
  templateRevision: templateRevisionSchema,
  format: z.enum(["xlsx", "tsv"]).default("xlsx"),
  includeHeaders: z.boolean().optional(),
  rows: z
    .array(
      z.strictObject({
        approved: z.literal(true),
        values: candidateValuesSchema,
      }),
    )
    .min(1)
    .max(MAX_EXPORT_ROWS),
});

export type ExportRequest = z.infer<typeof exportRequestSchema>;
