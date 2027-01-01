import "server-only";

import { setTimeout as wait } from "node:timers/promises";

import { AiError, canRetry } from "@/lib/ai/ai-errors";
import type {
  AdapterResult,
  ModelProvider,
  ModelRequest,
  ProviderAdapter,
} from "@/lib/ai/model-provider";
import type { ProviderName } from "@/lib/ai/provider-registry";
import { parseModelOutput } from "@/lib/ai/structured-output";

type Target = {
  provider: ProviderName;
  model: string;
  generate: ProviderAdapter;
};

export type ProviderAttempt = {
  provider: ProviderName;
  model: string;
  attempt: number;
  durationMs: number;
  inputTokens?: number;
  outputTokens?: number;
  retryCount: number;
  fallback: boolean;
  errorCategory?: AiError["code"];
};

function reportedTokenCount(value: unknown) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : undefined;
}

function stopped(signal: AbortSignal) {
  return new AiError(
    signal.aborted ? "PROVIDER_CANCELLED" : "PROVIDER_TIMEOUT",
  );
}

async function runAttempt(
  target: Target,
  request: ModelRequest,
  parent: AbortSignal,
  timeoutMs: number,
) {
  if (parent.aborted) throw stopped(parent);

  const deadline = new AbortController();
  const signal = AbortSignal.any([parent, deadline.signal]);
  const timer = setTimeout(
    () => deadline.abort(new AiError("PROVIDER_TIMEOUT")),
    timeoutMs,
  );
  let onAbort: () => void = () => {};

  try {
    const aborted = new Promise<never>((_, reject) => {
      onAbort = () => reject(stopped(parent));
      signal.addEventListener("abort", onAbort, { once: true });
    });
    return await Promise.race([target.generate(request, signal), aborted]);
  } catch (error) {
    if (signal.aborted) throw stopped(parent);
    if (error instanceof AiError) throw error;
    // Unexpected implementation errors are unavailable, with no automatic retransmission.
    throw new AiError("PROVIDER_UNAVAILABLE", { transient: false });
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", onAbort);
  }
}

export function createProviderWithPolicy({
  primary,
  fallback,
  timeoutMs,
  maxRetries,
  record,
  random = Math.random,
}: {
  primary: Target;
  fallback?: Target;
  timeoutMs: number;
  maxRetries: number;
  record: (attempt: ProviderAttempt) => void;
  random?: () => number;
}): ModelProvider {
  return {
    async generate(request, signal) {
      const start = performance.now();
      const deadline = start + timeoutMs;
      const primaryDeadline = fallback
        ? start + Math.round(timeoutMs * 0.6)
        : deadline;
      let attempt = 0;
      let retryCount = 0;

      async function generateFrom(
        target: Target,
        cutoff: number,
        onFallback: boolean,
      ): Promise<unknown> {
        for (;;) {
          if (signal.aborted || performance.now() >= cutoff)
            throw stopped(signal);
          const started = performance.now();
          let output: AdapterResult | undefined;
          let failure: AiError | undefined;
          attempt += 1;
          try {
            output = await runAttempt(
              target,
              request,
              signal,
              Math.ceil(cutoff - started),
            );
            return parseModelOutput(output.text, request.validateOutput);
          } catch (error) {
            failure =
              error instanceof AiError
                ? error
                : new AiError("PROVIDER_UNAVAILABLE", { transient: false });
          } finally {
            record({
              provider: target.provider,
              model: target.model,
              attempt,
              durationMs: Math.round(performance.now() - started),
              inputTokens: reportedTokenCount(output?.inputTokens),
              outputTokens: reportedTokenCount(output?.outputTokens),
              retryCount,
              fallback: onFallback,
              errorCategory: failure?.code,
            });
          }

          if (signal.aborted) throw stopped(signal);
          if (!canRetry(failure) || retryCount >= maxRetries) throw failure;
          const jitteredDelay = Math.round(
            120 * 2 ** retryCount * (0.75 + random() * 0.5),
          );
          const delay = Math.max(
            jitteredDelay,
            failure.options.retryAfterMs ?? 0,
          );
          if (performance.now() + delay >= cutoff) throw failure;
          retryCount += 1;
          try {
            await wait(delay, undefined, { signal });
          } catch {
            throw stopped(signal);
          }
        }
      }

      try {
        return await generateFrom(primary, primaryDeadline, false);
      } catch (error) {
        if (signal.aborted) throw stopped(signal);
        if (
          !fallback ||
          !(error instanceof AiError) ||
          !canRetry(error) ||
          performance.now() >= deadline
        )
          throw error;
      }

      try {
        return await generateFrom(fallback, deadline, true);
      } catch (error) {
        if (signal.aborted) throw stopped(signal);
        if (!(error instanceof AiError) || !canRetry(error)) throw error;
        throw new AiError("ALL_PROVIDERS_FAILED");
      }
    },
  };
}
