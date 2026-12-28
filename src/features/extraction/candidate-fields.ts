import type { CandidateFieldKey } from "@/features/extraction/extraction.schema";

export const candidateFields: Record<
  CandidateFieldKey,
  {
    label: string;
    input?: "email" | "tel" | "number" | "date" | "skills" | "long";
  }
> = {
  fullName: { label: "Full name" },
  email: { label: "Email", input: "email" },
  phone: { label: "Phone", input: "tel" },
  location: { label: "Current location" },
  totalExperienceYears: { label: "Total experience (years)", input: "number" },
  skills: { label: "Skills", input: "skills" },
  currentCompany: { label: "Current company" },
  currentDesignation: { label: "Current designation" },
  currentCtcLpa: { label: "Current CTC (LPA)", input: "number" },
  expectedCtcLpa: { label: "Expected CTC (LPA)", input: "number" },
  noticePeriodDays: { label: "Official notice (days)", input: "number" },
  earliestJoiningDays: { label: "Earliest joining (days)", input: "number" },
  lastWorkingDate: { label: "Last working date", input: "date" },
  preferredLocation: { label: "Preferred location" },
  remarks: { label: "Remarks", input: "long" },
};
