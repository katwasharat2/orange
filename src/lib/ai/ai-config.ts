import "server-only";

import { z } from "zod";

import { AiError } from "@/lib/ai/ai-errors";
import type { AdapterOptions } from "@/lib/ai/model-provider";
import {
  isProviderName,
  providerDefinition,
  type ProviderName,
} from "@/lib/ai/provider-registry";

type Environment = Readonly<Record<string, string | undefined>>;
type ProviderTarget = Omit<AdapterOptions, "maxOutputTokens"> & {
  provider: ProviderName;
};

export type AiConfig = {
  primary: ProviderTarget;
  fallback?: ProviderTarget;
  timeoutMs: number;
  maxRetries: number;
  maxOutputTokens: number;
};

export type AiAvailability = { primary: string; fallback?: string };

const modelSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[\w][\w./:@+-]*$/);
const keySchema = z
  .string()
  .min(1)
  .max(512)
  .regex(/^[!-~]+$/);
const endpointSchema = z
  .url({ protocol: /^https?$/ })
  .pipe(
    z.string().refine((value) => {
      const url = new URL(value);
      return url.href === url.origin + "/";
    }, "Must be a credential-free HTTP(S) origin"),
  )
  .transform((value) => new URL(value).origin);
const outputModeSchema = z.enum(["schema", "json", "prompt"]);

function integer(minimum: number, maximum: number) {
  return z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(z.number().int().min(minimum).max(maximum));
}

const policySchema = z.object({
  AI_FALLBACK_ENABLED: z.enum(["true", "false"]).default("false"),
  // The route runs document parsing before generation and finalizes the credit afterward.
  AI_TIMEOUT_MS: integer(1_000, 25_000)
    .optional()
    .transform((value) => value ?? 20_000),
  AI_MAX_RETRIES: integer(0, 2)
    .optional()
    .transform((value) => value ?? 1),
  AI_MAX_OUTPUT_TOKENS: integer(256, 8_192)
    .optional()
    .transform((value) => value ?? 4_096),
});

function setting(environment: Environment, key: string) {
  return environment[key]?.trim() || undefined;
}

function readTarget(
  environment: Environment,
  fallback: boolean,
): ProviderTarget {
  const prefix = fallback ? "AI_FALLBACK_" : "AI_";
  const providerVariable = `${prefix}PROVIDER`;
  const configured = setting(environment, providerVariable);
  const provider = configured ?? (fallback ? undefined : "gemini");
  if (!provider || !isProviderName(provider)) {
    throw new AiError("UNSUPPORTED_PROVIDER", { variable: providerVariable });
  }
  const definition = providerDefinition(provider);
  const modelVariable = `${prefix}MODEL`;
  const model = modelSchema.safeParse(
    setting(environment, modelVariable) ??
      (!fallback && provider === "gemini"
        ? setting(environment, "GEMINI_MODEL")
        : undefined),
  );
  if (!model.success)
    throw new AiError("INVALID_MODEL", { variable: modelVariable });

  const outputVariable = `${prefix}OUTPUT_MODE`;
  const output = outputModeSchema.safeParse(
    setting(environment, outputVariable) ?? definition.defaultOutputMode,
  );
  if (
    !output.success ||
    (definition.supportedOutputModes &&
      !definition.supportedOutputModes.includes(output.data))
  ) {
    throw new AiError("INVALID_AI_CONFIG", { variable: outputVariable });
  }

  const target: ProviderTarget = {
    provider,
    model: model.data,
    outputMode: output.data,
  };
  if (definition.apiKeyVariable) {
    const key = keySchema.safeParse(
      setting(environment, definition.apiKeyVariable),
    );
    if (!key.success)
      throw new AiError("INVALID_API_KEY", {
        variable: definition.apiKeyVariable,
      });
    target.apiKey = key.data;
  }
  if (definition.endpoint) {
    const endpoint = endpointSchema.safeParse(
      setting(environment, definition.endpoint.variable) ??
        definition.endpoint.defaultUrl,
    );
    if (!endpoint.success)
      throw new AiError("INVALID_AI_CONFIG", {
        variable: definition.endpoint.variable,
      });
    target.baseUrl = endpoint.data;
  }
  return target;
}

export function readAiConfig(environment: Environment): AiConfig {
  const policy = policySchema.safeParse({
    AI_FALLBACK_ENABLED: setting(environment, "AI_FALLBACK_ENABLED"),
    AI_TIMEOUT_MS: setting(environment, "AI_TIMEOUT_MS"),
    AI_MAX_RETRIES: setting(environment, "AI_MAX_RETRIES"),
    AI_MAX_OUTPUT_TOKENS: setting(environment, "AI_MAX_OUTPUT_TOKENS"),
  });
  if (!policy.success)
    throw new AiError("INVALID_AI_CONFIG", {
      variable: String(policy.error.issues[0]?.path[0]),
    });

  const primary = readTarget(environment, false);
  const fallback =
    policy.data.AI_FALLBACK_ENABLED === "true"
      ? readTarget(environment, true)
      : undefined;
  if (
    fallback?.provider === primary.provider &&
    fallback.model === primary.model
  ) {
    throw new AiError("INVALID_AI_CONFIG", { variable: "AI_FALLBACK_MODEL" });
  }
  return {
    primary,
    fallback,
    timeoutMs: policy.data.AI_TIMEOUT_MS,
    maxRetries: policy.data.AI_MAX_RETRIES,
    maxOutputTokens: policy.data.AI_MAX_OUTPUT_TOKENS,
  };
}

function processingLabel(provider: ProviderName) {
  const definition = providerDefinition(provider);
  return definition.processingLabel ?? definition.label;
}

export function getAiAvailability(
  environment: Environment,
): AiAvailability | null {
  try {
    const config = readAiConfig(environment);
    return {
      primary: processingLabel(config.primary.provider),
      fallback: config.fallback
        ? processingLabel(config.fallback.provider)
        : undefined,
    };
  } catch (error) {
    if (error instanceof AiError) return null;
    throw error;
  }
}
