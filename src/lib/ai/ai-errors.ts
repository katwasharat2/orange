export type AiErrorCode =
  | "PROVIDER_UNAVAILABLE"
  | "PROVIDER_TIMEOUT"
  | "RATE_LIMIT_EXCEEDED"
  | "INVALID_API_KEY"
  | "INVALID_MODEL"
  | "INVALID_MODEL_OUTPUT"
  | "PROVIDER_QUOTA_EXCEEDED"
  | "UNSUPPORTED_PROVIDER"
  | "ALL_PROVIDERS_FAILED"
  | "INVALID_AI_CONFIG"
  | "PROVIDER_REFUSED"
  | "PROVIDER_CANCELLED";

export class AiError extends Error {
  constructor(
    readonly code: AiErrorCode,
    readonly options: {
      retryAfterMs?: number;
      transient?: boolean;
      variable?: string;
    } = {},
  ) {
    super(options.variable ? `${code}: ${options.variable}` : code);
  }
}

export function canRetry(error: AiError) {
  return (
    error.options.transient !== false &&
    (error.code === "RATE_LIMIT_EXCEEDED" ||
      error.code === "PROVIDER_TIMEOUT" ||
      error.code === "PROVIDER_UNAVAILABLE")
  );
}
