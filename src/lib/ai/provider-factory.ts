import "server-only";

import { readAiConfig } from "@/lib/ai/ai-config";
import {
  createProviderWithPolicy,
  type ProviderAttempt,
} from "@/lib/ai/provider-policy";
import { providerDefinition } from "@/lib/ai/provider-registry";

export function createModelProvider(
  environment: Readonly<Record<string, string | undefined>>,
  record: (attempt: ProviderAttempt) => void = (attempt) =>
    console.info({ event: "ai.provider_attempt", ...attempt }),
) {
  const config = readAiConfig(environment);
  function createTarget(target: typeof config.primary) {
    return {
      provider: target.provider,
      model: target.model,
      generate: providerDefinition(target.provider).create({
        ...target,
        maxOutputTokens: config.maxOutputTokens,
      }),
    };
  }
  return createProviderWithPolicy({
    primary: createTarget(config.primary),
    fallback: config.fallback ? createTarget(config.fallback) : undefined,
    timeoutMs: config.timeoutMs,
    maxRetries: config.maxRetries,
    record,
  });
}
