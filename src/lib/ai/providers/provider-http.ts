import "server-only";

import { z } from "zod";

import { AiError } from "@/lib/ai/ai-errors";

const MAX_HTTP_BODY_BYTES = 512 * 1024;
const codeSchema = z.union([z.string(), z.number()]);
const providerErrorSchema = z.object({
  error: z.object({
    code: codeSchema.optional(),
    type: codeSchema.optional(),
    status: z.string().optional(),
    details: z.array(z.object({ reason: z.string().optional() })).optional(),
  }),
});

const safetyCodes = new Set([
  "content_policy_violation",
  "content_filter",
  "content_filter_error",
  "moderation_blocked",
  "prompt_blocked",
  "safety",
  "responsible_ai_policy_violation",
]);
const keyCodes = new Set([
  "invalid_api_key",
  "api_key_invalid",
  "api_key_expired",
  "authentication_error",
  "invalid_auth",
]);
const quotaCodes = new Set([
  "insufficient_quota",
  "billing_hard_limit_reached",
  "quota_exceeded",
  "provider_quota_exceeded",
  "credits_exhausted",
  "payment_required",
]);
const modelCodes = new Set([
  "model_not_found",
  "invalid_model",
  "model_not_available",
  "model_not_supported",
]);

export function classifyProviderStatus(
  status: number,
  payload?: unknown,
  retryAfterMs?: number,
) {
  const parsed = providerErrorSchema.safeParse(payload);
  const error = parsed.data?.error;
  const codes = [
    error?.code,
    error?.type,
    error?.status,
    ...(error?.details ?? []).map(({ reason }) => reason),
  ]
    .filter((code): code is string => typeof code === "string")
    .map((code) => code.toLowerCase());
  if (codes.some((code) => safetyCodes.has(code)))
    return new AiError("PROVIDER_REFUSED");
  if (codes.some((code) => keyCodes.has(code)))
    return new AiError("INVALID_API_KEY");
  if (status === 402 || codes.some((code) => quotaCodes.has(code)))
    return new AiError("PROVIDER_QUOTA_EXCEEDED");
  if (codes.some((code) => modelCodes.has(code)))
    return new AiError("INVALID_MODEL");
  if (status === 401 || status === 403) return new AiError("INVALID_API_KEY");
  if (status === 404) return new AiError("INVALID_MODEL");
  if (status === 429)
    return new AiError("RATE_LIMIT_EXCEEDED", { retryAfterMs });
  if (status === 408 || status === 504)
    return new AiError("PROVIDER_TIMEOUT", { retryAfterMs });
  if (status >= 500 && status < 600)
    return new AiError("PROVIDER_UNAVAILABLE", { retryAfterMs });
  return new AiError("INVALID_AI_CONFIG");
}

function retryDelay(header: string | null) {
  if (!header) return undefined;
  const delay = /^\d+$/.test(header)
    ? Number(header) * 1000
    : Date.parse(header) - Date.now();
  return Number.isFinite(delay) ? Math.max(0, delay) : undefined;
}

async function readResponseJson(response: Response): Promise<unknown> {
  const reader = response.body?.getReader();
  if (!reader) throw new AiError("INVALID_MODEL_OUTPUT");
  const decoder = new TextDecoder();
  let length = 0;
  let text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > MAX_HTTP_BODY_BYTES) {
        void reader.cancel().catch(() => {});
        throw new AiError("INVALID_MODEL_OUTPUT");
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
  try {
    const value: unknown = JSON.parse(text + decoder.decode());
    return value;
  } catch {
    throw new AiError("INVALID_MODEL_OUTPUT");
  }
}

export async function fetchProvider(
  input: RequestInfo | URL,
  init?: RequestInit,
) {
  const signal =
    init?.signal ?? (input instanceof Request ? input.signal : undefined);
  let response: Response;
  try {
    response = await fetch(input, {
      ...init,
      redirect: "manual",
      cache: "no-store",
    });
  } catch {
    if (signal?.aborted) throw signal.reason;
    throw new AiError("PROVIDER_UNAVAILABLE");
  }

  if (!response.ok) {
    const payload = await readResponseJson(response).catch(() => undefined);
    throw classifyProviderStatus(
      response.status,
      payload,
      retryDelay(response.headers.get("Retry-After")),
    );
  }
  return response;
}

export async function providerJson(
  url: string,
  headers: Record<string, string>,
  body: unknown,
  signal: AbortSignal,
) {
  const response = await fetchProvider(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal,
  });
  try {
    return await readResponseJson(response);
  } catch (error) {
    if (signal.aborted) throw signal.reason;
    if (error instanceof AiError) throw error;
    throw new AiError("PROVIDER_UNAVAILABLE");
  }
}
