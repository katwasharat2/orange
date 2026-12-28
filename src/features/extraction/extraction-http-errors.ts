import {
  ExtractionError,
  type ExtractionErrorCode,
} from "@/features/extraction/extraction-error";
import { ApiError } from "@/lib/http/api-error";

const responses: Record<ExtractionErrorCode, [number, string]> = {
  MULTIPLE_CANDIDATES: [
    422,
    "These sources appear to describe multiple candidates. Submit material for one candidate at a time.",
  ],
  NO_CANDIDATE: [
    422,
    "No candidate could be identified. Check the resume or screening notes and try again.",
  ],
  SOURCE_TEXT_LIMIT: [
    422,
    "Resume text and screening notes together exceed 30,000 characters. Shorten the sources and retry.",
  ],
  MONTHLY_LIMIT: [
    429,
    "You’ve used your extraction credits for this UTC calendar month.",
  ],
  DAILY_LIMIT: [
    429,
    "You’ve reached today’s extraction request limit. It resets at midnight UTC.",
  ],
  REQUEST_IN_PROGRESS: [
    409,
    "This request is already processing. Wait before starting another extraction.",
  ],
  REQUEST_ALREADY_PROCESSED: [
    409,
    "This request was already processed. Start a new request to extract again.",
  ],
  INVALID_MODEL_OUTPUT: [
    422,
    "The model returned an unusable result. Try again with clearer candidate notes.",
  ],
  PROVIDER_UNAVAILABLE: [
    503,
    "Extraction is temporarily unavailable. Please try again later.",
  ],
  PROVIDER_TIMEOUT: [
    504,
    "Extraction took too long. You can start a new request.",
  ],
  SESSION_ENDED: [401, "Sign in to extract candidate details."],
};

export function toExtractionApiError(error: unknown) {
  if (error instanceof ApiError) return error;
  if (error instanceof ExtractionError) {
    const [status, message] = responses[error.code];
    return new ApiError(status, error.code, message);
  }
  return undefined;
}
