import { z } from "zod";

export const MAX_NOTES_LENGTH = 8_000;
export const MAX_EXTRACTION_BODY_BYTES = 64 * 1024;

const shortText = z.string().trim().min(1).max(160);
const phone = z
  .string()
  .trim()
  .regex(/^\+?[\d ().-]+$/)
  .max(32)
  .refine((value) => {
    const digits = value.replace(/\D/g, "");
    return digits.length >= 7 && digits.length <= 15;
  });
const salary = z.number().min(0).max(10_000);
const joiningDays = z.number().int().min(0).max(730);

export const candidateValuesSchema = z.strictObject({
  fullName: shortText.nullable(),
  email: z.email().max(254).nullable(),
  phone: phone.nullable(),
  location: shortText.nullable(),
  totalExperienceYears: z.number().min(0).max(70).nullable(),
  skills: z.array(z.string().trim().min(1).max(80)).min(1).max(30).nullable(),
  currentCompany: shortText.nullable(),
  currentDesignation: shortText.nullable(),
  currentCtcLpa: salary.nullable(),
  expectedCtcLpa: salary.nullable(),
  noticePeriodDays: joiningDays.nullable(),
  earliestJoiningDays: joiningDays.nullable(),
  lastWorkingDate: z.iso.date().nullable(),
  preferredLocation: shortText.nullable(),
  remarks: z.string().trim().min(1).max(350).nullable(),
});

export const candidateFieldKeySchema = candidateValuesSchema.keyof();
export type CandidateFieldKey = z.infer<typeof candidateFieldKeySchema>;
export type CandidateValues = z.infer<typeof candidateValuesSchema>;

const proposedValue = z.union([
  z.string().max(350),
  z.number(),
  z.array(z.string().max(80)).max(30),
  z.null(),
]);

const status = z.enum(["present", "missing", "needs_review", "conflict"]);
export const MAX_EVIDENCE_QUOTE_LENGTH = 350;
export const evidenceSourceSchema = z.enum(["resume", "notes"]);
export const evidenceSchema = z.strictObject({
  source: evidenceSourceSchema,
  quote: z.string().min(1).max(MAX_EVIDENCE_QUOTE_LENGTH),
});
export type Evidence = z.infer<typeof evidenceSchema>;
export type EvidenceSource = z.infer<typeof evidenceSourceSchema>;

export const modelExtractionSchema = z.strictObject({
  candidateCount: z.enum(["none", "one", "multiple"]),
  facts: z
    .array(
      z.strictObject({
        field: candidateFieldKeySchema,
        value: proposedValue,
        status,
        quotes: z.array(evidenceSchema).max(4),
      }),
    )
    .max(45),
});

export type ModelExtraction = z.infer<typeof modelExtractionSchema>;

const fieldFactSchema = z.strictObject({
  value: proposedValue,
  status,
  evidence: z.array(evidenceSchema),
  reason: z.string().min(1).max(240).nullable(),
});

export type FieldFact = z.infer<typeof fieldFactSchema>;

export const extractionResultSchema = z
  .strictObject({
    candidateId: z.uuid(),
    fields: z.record(candidateFieldKeySchema, fieldFactSchema),
  })
  .superRefine(({ fields }, context) => {
    for (const key of candidateFieldKeySchema.options) {
      const { value, status, evidence } = fields[key];
      const missing = status === "missing" || status === "conflict";
      if (
        !candidateValuesSchema.shape[key].safeParse(value).success ||
        (missing && value !== null) ||
        (status === "present" && (value === null || evidence.length === 0))
      ) {
        context.addIssue({
          code: "custom",
          path: ["fields", key],
          message: "Invalid field fact.",
        });
      }
    }
  });

export const extractionInputSchema = z.strictObject({
  requestId: z.uuid(),
  notes: z.string().max(MAX_NOTES_LENGTH).trim().default(""),
});

export type ExtractionInput = z.infer<typeof extractionInputSchema>;
export type ExtractionResult = z.infer<typeof extractionResultSchema>;

export const extractionEnvelopeSchema = z.union([
  z.object({ data: extractionResultSchema }),
  z.object({ error: z.object({ code: z.string(), message: z.string() }) }),
]);
