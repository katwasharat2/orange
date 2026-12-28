import { candidateFields } from "@/features/extraction/candidate-fields";
import type { CandidateFieldKey } from "@/features/extraction/extraction.schema";

export function buildFollowUp(fields: CandidateFieldKey[]) {
  if (!fields.length) return "";
  const items = fields.map((field) => `- ${candidateFields[field].label}`);
  return [
    "Hi, could you please confirm the following details for your application?",
    "",
    ...items,
    "",
    "Thank you!",
  ].join("\n");
}
