import {
  ExtractionError,
  type ExtractionErrorCode,
} from "@/features/extraction/extraction-error";
import { AiError, type AiErrorCode } from "@/lib/ai/ai-errors";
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
  SESSION_ENDED: [401, "Sign in to extract candidate details."],
};

const providerResponses: Record<AiErrorCode, [number, string]> = {
  INVALID_MODEL_OUTPUT: [
    422,
    "The extraction provider returned an unusable result. Try again or contact your workspace administrator.",
  ],
  PROVIDER_UNAVAILABLE: [
    503,
    "Extraction is temporarily unavailable. Please try again later.",
  ],
  PROVIDER_TIMEOUT: [
    504,
    "Extraction took too long. You can start a new request.",
  ],
  RATE_LIMIT_EXCEEDED: [
    429,
    "The extraction provider is busy. Try again later.",
  ],
  INVALID_API_KEY: [
    503,
    "The extraction provider could not authenticate. Contact your workspace administrator.",
  ],
  INVALID_MODEL: [
    503,
    "The configured extraction model is unavailable. Contact your workspace administrator.",
  ],
  PROVIDER_QUOTA_EXCEEDED: [
    503,
    "The extraction provider has reached its usage limit. Contact your workspace administrator.",
  ],
  UNSUPPORTED_PROVIDER: [
    503,
    "The extraction provider is unsupported. Contact your workspace administrator.",
  ],
  INVALID_AI_CONFIG: [
    503,
    "Extraction is unavailable until the workspace AI settings are configured.",
  ],
  ALL_PROVIDERS_FAILED: [
    503,
    "The configured extraction providers are temporarily unavailable. Try again later.",
  ],
  PROVIDER_REFUSED: [
    422,
    "The extraction provider declined this request. Review the source material before submitting it again.",
  ],
  PROVIDER_CANCELLED: [408, "The extraction request was cancelled."],
};

export function toExtractionApiError(error: unknown) {
  if (error instanceof ApiError) return error;
  if (error instanceof AiError) {
    const [status, message] = providerResponses[error.code];
    return new ApiError(status, error.code, message);
  }
  if (error instanceof ExtractionError) {
    const [status, message] = responses[error.code];
    return new ApiError(status, error.code, message);
  }
  return undefined;
}
