import { describe, expect, it, vi } from "vitest";

import { readAiConfig } from "@/lib/ai/ai-config";
import { AiError } from "@/lib/ai/ai-errors";
import type { ProviderAdapter } from "@/lib/ai/model-provider";
import { createProviderWithPolicy } from "@/lib/ai/provider-policy";

vi.mock("server-only", () => ({}));

const load = (extra: Record<string, string> = {}) =>
  readAiConfig({
    GEMINI_MODEL: "gemini-legacy",
    GEMINI_API_KEY: "fixture-key",
    ...extra,
  });
const request = {
  instructions: "Return JSON",
  sources: { notes: "Fixture data" },
  responseSchema: { type: "object" },
};
const good = {
  text: '{"candidateCount":"one","facts":[]}',
  inputTokens: 9,
  outputTokens: 5,
};

describe("AI configuration", () => {
  it("uses legacy Gemini variables and defaults to no fallback", () => {
    expect(load()).toMatchObject({
      primary: { provider: "gemini", model: "gemini-legacy" },
      timeoutMs: 20_000,
      maxRetries: 1,
    });
    expect(load().fallback).toBeUndefined();
  });

  it("switches providers and validates only enabled keys and settings", () => {
    expect(
      readAiConfig({
        AI_PROVIDER: "groq",
        AI_MODEL: "fixture-model",
        GROQ_API_KEY: "fixture-key",
        AI_FALLBACK_PROVIDER: "unknown",
      }),
    ).toMatchObject({
      primary: { provider: "groq", model: "fixture-model", outputMode: "json" },
    });
    expect(() =>
      load({ AI_PROVIDER: "groq", AI_MODEL: "fixture-model" }),
    ).toThrow(expect.objectContaining({ code: "INVALID_API_KEY" }));
    expect(() => load({ AI_PROVIDER: "unknown" })).toThrow(
      expect.objectContaining({ code: "UNSUPPORTED_PROVIDER" }),
    );
    expect(() => load({ AI_FALLBACK_ENABLED: "yes" })).toThrow(
      expect.objectContaining({ code: "INVALID_AI_CONFIG" }),
    );
  });

  it("requires explicit fallback models and rejects unsafe or invalid endpoints", () => {
    expect(() =>
      load({ AI_FALLBACK_ENABLED: "true", AI_FALLBACK_PROVIDER: "gemini" }),
    ).toThrow(expect.objectContaining({ code: "INVALID_MODEL" }));
    const local = readAiConfig({
      AI_PROVIDER: "ollama",
      AI_MODEL: "fixture:latest",
      OLLAMA_BASE_URL: "http://ollama:11434/",
    });
    expect(local.primary).toMatchObject({ baseUrl: "http://ollama:11434" });
    for (const endpoint of [
      "invalid endpoint",
      "file:///a",
      "http://ollama/?",
      "http://user:pass@ollama",
      "http://ollama/?q=1",
    ]) {
      expect(() =>
        readAiConfig({
          AI_PROVIDER: "ollama",
          AI_MODEL: "fixture:latest",
          OLLAMA_BASE_URL: endpoint,
        }),
      ).toThrow(AiError);
    }
    expect(() => load({ AI_TIMEOUT_MS: "45000", AI_MAX_RETRIES: "6" })).toThrow(
      AiError,
    );
  });
});

function configure(
  primary: ProviderAdapter,
  fallback?: ProviderAdapter,
  maxRetries = 0,
  timeoutMs = 300,
) {
  const record = vi.fn();
  const provider = createProviderWithPolicy({
    primary: { provider: "groq", model: "test", generate: primary },
    fallback: fallback
      ? { provider: "gemini", model: "test", generate: fallback }
      : undefined,
    maxRetries,
    timeoutMs,
    record,
    random: () => 0,
  });
  return { provider, record };
}

describe("provider policy", () => {
  it("falls back on rate limiting, preserves sources and logs only metadata", async () => {
    const primary = vi
      .fn()
      .mockRejectedValue(new AiError("RATE_LIMIT_EXCEEDED"));
    const fallback = vi.fn().mockResolvedValue(good);
    const { provider, record } = configure(primary, fallback);
    await expect(
      provider.generate(request, new AbortController().signal),
    ).resolves.toEqual({ candidateCount: "one", facts: [] });
    expect(fallback).toHaveBeenCalledWith(request, expect.any(AbortSignal));
    expect(record.mock.calls.map(([attempt]) => attempt)).toMatchObject([
      {
        provider: "groq",
        errorCategory: "RATE_LIMIT_EXCEEDED",
        retryCount: 0,
        fallback: false,
      },
      { provider: "gemini", inputTokens: 9, outputTokens: 5, fallback: true },
    ]);
    expect(JSON.stringify(record.mock.calls)).not.toContain("Fixture data");
  });

  it("bounds retries and never falls back when disabled", async () => {
    const primary = vi
      .fn()
      .mockRejectedValue(new AiError("PROVIDER_UNAVAILABLE"));
    const { provider } = configure(primary, undefined, 1);
    await expect(
      provider.generate(request, new AbortController().signal),
    ).rejects.toMatchObject({ code: "PROVIDER_UNAVAILABLE" });
    expect(primary).toHaveBeenCalledTimes(2);
  });

  it("uses fallback on timeout and aborts the timed-out attempt", async () => {
    const primary = vi.fn(() => new Promise<never>(() => {}));
    const fallback = vi.fn().mockResolvedValue(good);
    const { provider } = configure(primary, fallback, 0, 150);
    await expect(
      provider.generate(request, new AbortController().signal),
    ).resolves.toEqual({ candidateCount: "one", facts: [] });
    expect(primary.mock.calls[0]).toBeDefined();
    expect(primary).toHaveBeenCalledWith(
      request,
      expect.objectContaining({ aborted: true }),
    );
  });

  it.each([
    "INVALID_API_KEY",
    "INVALID_MODEL",
    "PROVIDER_QUOTA_EXCEEDED",
    "PROVIDER_REFUSED",
  ] as const)("stops on %s before retry or fallback", async (code) => {
    const primary = vi.fn().mockRejectedValue(new AiError(code));
    const fallback = vi.fn();
    const { provider } = configure(primary, fallback, 2);
    await expect(
      provider.generate(request, new AbortController().signal),
    ).rejects.toMatchObject({ code });
    expect(primary).toHaveBeenCalledOnce();
    expect(fallback).not.toHaveBeenCalled();
  });

  it("reports exhaustion across the two providers and blocks fallback on malformed output", async () => {
    const primary = vi
      .fn()
      .mockRejectedValue(new AiError("PROVIDER_UNAVAILABLE"));
    const fallback = vi
      .fn()
      .mockRejectedValue(new AiError("RATE_LIMIT_EXCEEDED"));
    const { provider } = configure(primary, fallback);
    await expect(
      provider.generate(request, new AbortController().signal),
    ).rejects.toMatchObject({ code: "ALL_PROVIDERS_FAILED" });

    primary.mockResolvedValue({ text: "text preceding a JSON object {}" });
    fallback.mockClear();
    await expect(
      provider.generate(request, new AbortController().signal),
    ).rejects.toMatchObject({ code: "INVALID_MODEL_OUTPUT" });
    expect(fallback).not.toHaveBeenCalled();
  });

  it("propagates caller cancellation and never starts fallback after cancellation", async () => {
    const controller = new AbortController();
    const primary = vi.fn(() => new Promise<never>(() => {}));
    const fallback = vi.fn();
    const { provider } = configure(primary, fallback);
    const pending = provider.generate(request, controller.signal);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ code: "PROVIDER_CANCELLED" });
    expect(primary).toHaveBeenCalledWith(
      request,
      expect.objectContaining({ aborted: true }),
    );
    expect(fallback).not.toHaveBeenCalled();
  });
});
