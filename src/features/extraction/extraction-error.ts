export type ExtractionErrorCode =
  | "MULTIPLE_CANDIDATES"
  | "NO_CANDIDATE"
  | "SOURCE_TEXT_LIMIT"
  | "MONTHLY_LIMIT"
  | "DAILY_LIMIT"
  | "REQUEST_IN_PROGRESS"
  | "REQUEST_ALREADY_PROCESSED"
  | "SESSION_ENDED";

export class ExtractionError extends Error {
  constructor(readonly code: ExtractionErrorCode) {
    super(code);
  }
}
