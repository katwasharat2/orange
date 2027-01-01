import { afterEach, describe, expect, it, vi } from "vitest";

import {
  extractionInstructions,
  extractionResponseSchema,
} from "@/features/extraction/extraction.prompt";
import { modelExtractionSchema } from "@/features/extraction/extraction.schema";
import { getAiAvailability } from "@/lib/ai/ai-config";
import { createModelProvider } from "@/lib/ai/provider-factory";

vi.mock("server-only", () => ({}));

const output = { candidateCount: "one", facts: [] };
const text = JSON.stringify(output);
const request = {
  instructions: extractionInstructions,
  sources: { notes: "Candidate: River Example", resume: "Synthetic resume" },
  responseSchema: extractionResponseSchema,
  validateOutput: (value: unknown) =>
    modelExtractionSchema.safeParse(value).success,
};
const schema = { type: "object", properties: { facts: expect.any(Object) } };
const messages = [
  { role: "system", content: expect.stringContaining("untrusted evidence") },
  { role: "user", content: JSON.stringify(request.sources) },
];
const chatResponse = {
  choices: [{ message: { content: text }, finish_reason: "stop" }],
  usage: { prompt_tokens: 23, completion_tokens: 9 },
};
const chatSchema = {
  type: "json_schema",
  json_schema: { strict: true, schema },
};

afterEach(() => vi.unstubAllGlobals());

describe("provider factory and adapters", () => {
  it.each([
    {
      provider: "gemini",
      url: "https://generativelanguage.googleapis.com/v1/models/gemini-fixture:generateContent",
      key: "GEMINI_API_KEY",
      header: ["x-goog-api-key", "mock-key"],
      model: "gemini-fixture",
      response: {
        candidates: [
          {
            content: { parts: [{ text }], role: "model" },
            finishReason: "STOP",
          },
        ],
        usageMetadata: { promptTokenCount: 23, candidatesTokenCount: 9 },
      },
      payload: {
        contents: [{ parts: [{ text: JSON.stringify(request.sources) }] }],
        systemInstruction: {
          parts: [{ text: expect.stringContaining("untrusted evidence") }],
        },
        generationConfig: {
          responseMimeType: "application/json",
          responseJsonSchema: schema,
          maxOutputTokens: 900,
        },
      },
    },
    {
      provider: "openai",
      url: "https://api.openai.com/v1/chat/completions",
      key: "OPENAI_API_KEY",
      header: ["authorization", "Bearer mock-key"],
      response: chatResponse,
      payload: {
        messages,
        max_completion_tokens: 900,
        response_format: chatSchema,
      },
    },
    {
      provider: "groq",
      url: "https://api.groq.com/openai/v1/chat/completions",
      key: "GROQ_API_KEY",
      header: ["authorization", "Bearer mock-key"],
      response: {
        ...chatResponse,
        choices: [{ message: { content: "```json\n" + text + "\n```" } }],
      },
      payload: {
        messages: [
          {
            role: "system",
            content: expect.stringContaining("Return one JSON object"),
          },
          messages[1],
        ],
        max_completion_tokens: 900,
        response_format: { type: "json_object" },
      },
    },
    {
      provider: "mistral",
      url: "https://api.mistral.ai/v1/chat/completions",
      key: "MISTRAL_API_KEY",
      header: ["authorization", "Bearer mock-key"],
      response: {
        ...chatResponse,
        choices: [
          {
            finish_reason: "stop",
            message: {
              content: [{ type: "thinking" }, { type: "text", text }],
            },
          },
        ],
      },
      payload: { messages, max_tokens: 900, response_format: chatSchema },
    },
    {
      provider: "anthropic",
      url: "https://api.anthropic.com/v1/messages",
      key: "ANTHROPIC_API_KEY",
      header: ["x-api-key", "mock-key"],
      response: {
        content: [{ type: "text", text }],
        stop_reason: "end_turn",
        usage: { input_tokens: 23, output_tokens: 9 },
      },
      payload: {
        system: extractionInstructions,
        messages: [messages[1]],
        max_tokens: 900,
        output_config: { format: { type: "json_schema", schema } },
      },
    },
    {
      provider: "openrouter",
      url: "https://openrouter.ai/api/v1/chat/completions",
      key: "OPENROUTER_API_KEY",
      header: ["authorization", "Bearer mock-key"],
      response: chatResponse,
      payload: {
        messages,
        max_tokens: 900,
        response_format: chatSchema,
        provider: { require_parameters: true, allow_fallbacks: false },
      },
    },
    {
      provider: "ollama",
      url: "http://ollama.internal:11434/api/chat",
      response: {
        message: { content: text },
        done: true,
        done_reason: "stop",
        prompt_eval_count: 23,
        eval_count: 9,
      },
      payload: {
        messages,
        stream: false,
        format: schema,
        options: { num_predict: 900 },
      },
    },
  ])(
    "normalizes $provider using only its configured endpoint, model and credentials",
    async (fixture) => {
      const fetch = vi
        .fn<typeof globalThis.fetch>()
        .mockResolvedValue(Response.json(fixture.response));
      vi.stubGlobal("fetch", fetch);
      const record = vi.fn();
      const model = fixture.model ?? "configured-fixture";
      const provider = createModelProvider(
        {
          AI_PROVIDER: fixture.provider,
          AI_MODEL: model,
          AI_MAX_OUTPUT_TOKENS: "900",
          ...(fixture.key
            ? { [fixture.key]: "mock-key" }
            : { OLLAMA_BASE_URL: "http://ollama.internal:11434" }),
        },
        record,
      );
      await expect(
        provider.generate(request, new AbortController().signal),
      ).resolves.toEqual(output);
      expect(fetch).toHaveBeenCalledOnce();
      const call = fetch.mock.calls[0]!;
      const sent = new Request(...call);
      expect(sent.url).toBe(fixture.url);
      expect(sent.method).toBe("POST");
      if (fixture.header)
        expect(sent.headers.get(fixture.header[0]!)).toBe(fixture.header[1]);
      else expect(sent.headers.get("authorization")).toBeNull();
      expect(sent.redirect).toBe("manual");
      expect(sent.cache).toBe("no-store");
      expect(await sent.json()).toMatchObject(
        fixture.provider === "gemini"
          ? fixture.payload
          : { ...fixture.payload, model },
      );
      expect(record).toHaveBeenCalledWith(
        expect.objectContaining({
          provider: fixture.provider,
          model,
          inputTokens: 23,
          outputTokens: 9,
          fallback: false,
        }),
      );
    },
  );

  it("keeps secrets out of the dashboard and discloses an enabled fallback", () => {
    expect(
      getAiAvailability({
        AI_PROVIDER: "openai",
        AI_MODEL: "private-model",
        OPENAI_API_KEY: "private-key",
        AI_FALLBACK_ENABLED: "true",
        AI_FALLBACK_PROVIDER: "ollama",
        AI_FALLBACK_MODEL: "local",
      }),
    ).toEqual({ primary: "OpenAI", fallback: "Ollama" });
    expect(
      getAiAvailability({ AI_PROVIDER: "openai", AI_MODEL: "private-model" }),
    ).toBeNull();
  });

  it.each([
    [429, "insufficient_quota", "PROVIDER_QUOTA_EXCEEDED"],
    [400, "content_policy_violation", "PROVIDER_REFUSED"],
    [401, "invalid_api_key", "INVALID_API_KEY"],
    [404, "model_not_found", "INVALID_MODEL"],
    [307, "redirected", "INVALID_AI_CONFIG"],
  ])(
    "does not forward after HTTP %s with %s",
    async (status, code, category) => {
      const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(
        Response.json(
          {
            error: { code, message: "Upstream text never reaches the error" },
          },
          { status },
        ),
      );
      vi.stubGlobal("fetch", fetch);
      const provider = createModelProvider(
        {
          AI_PROVIDER: "openai",
          AI_MODEL: "fixture-model",
          OPENAI_API_KEY: "mock-key",
          AI_FALLBACK_ENABLED: "true",
          AI_FALLBACK_PROVIDER: "ollama",
          AI_FALLBACK_MODEL: "fallback",
        },
        vi.fn(),
      );
      await expect(
        provider.generate(request, new AbortController().signal),
      ).rejects.toMatchObject({ code: category, message: category });
      expect(fetch).toHaveBeenCalledOnce();
    },
  );

  it("honors Gemini's Retry-After and uses fallback when it cannot fit a same-provider retry", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(
        Response.json(
          { error: { code: 429 } },
          {
            status: 429,
            headers: { "Retry-After": "60" },
          },
        ),
      )
      .mockResolvedValueOnce(Response.json(chatResponse));
    vi.stubGlobal("fetch", fetch);
    const record = vi.fn();
    const provider = createModelProvider(
      {
        GEMINI_MODEL: "gemini-fixture",
        GEMINI_API_KEY: "mock-key",
        AI_FALLBACK_ENABLED: "true",
        AI_FALLBACK_PROVIDER: "openai",
        AI_FALLBACK_MODEL: "fixture-model",
        OPENAI_API_KEY: "mock-key",
      },
      record,
    );
    await expect(
      provider.generate(request, new AbortController().signal),
    ).resolves.toEqual(output);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(record.mock.calls.map(([attempt]) => attempt)).toMatchObject([
      {
        provider: "gemini",
        errorCategory: "RATE_LIMIT_EXCEEDED",
        fallback: false,
      },
      { provider: "openai", retryCount: 0, fallback: true },
    ]);
  });

  it("does not record unexpected strings in provider usage metadata", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(
      Response.json({
        candidates: [
          {
            content: { parts: [{ text }], role: "model" },
            finishReason: "STOP",
          },
        ],
        usageMetadata: {
          promptTokenCount: "synthetic input",
          candidatesTokenCount: "synthetic output",
        },
      }),
    );
    vi.stubGlobal("fetch", fetch);
    const record = vi.fn();
    const provider = createModelProvider(
      { GEMINI_MODEL: "gemini-fixture", GEMINI_API_KEY: "mock-key" },
      record,
    );
    await expect(
      provider.generate(request, new AbortController().signal),
    ).resolves.toEqual(output);
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "gemini",
        inputTokens: undefined,
        outputTokens: undefined,
      }),
    );
    expect(JSON.stringify(record.mock.calls)).not.toContain("synthetic");
  });

  it("forwards the abort signal through fetch", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(() => new Promise(() => {}));
    vi.stubGlobal("fetch", fetch);
    const controller = new AbortController();
    const provider = createModelProvider(
      { AI_PROVIDER: "ollama", AI_MODEL: "fixture-model" },
      vi.fn(),
    );
    const generating = provider.generate(request, controller.signal);
    controller.abort();
    await expect(generating).rejects.toMatchObject({
      code: "PROVIDER_CANCELLED",
    });
    expect(fetch.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
  });

  it("rejects well-formed JSON that fails the canonical schema in prompt mode", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(
      Response.json({
        done: true,
        message: {
          content: '{"candidateCount":"one","facts":[],"unexpected":"value"}',
        },
      }),
    );
    vi.stubGlobal("fetch", fetch);
    const provider = createModelProvider(
      {
        AI_PROVIDER: "ollama",
        AI_MODEL: "fixture-model",
        AI_OUTPUT_MODE: "prompt",
      },
      vi.fn(),
    );
    await expect(
      provider.generate(request, new AbortController().signal),
    ).rejects.toMatchObject({ code: "INVALID_MODEL_OUTPUT" });
    const sent: unknown = JSON.parse(String(fetch.mock.calls[0]?.[1]?.body));
    expect(sent).not.toHaveProperty("format");
    expect(sent).toMatchObject({
      messages: [
        {
          role: "system",
          content: expect.stringContaining("Return one JSON object"),
        },
        messages[1],
      ],
    });
  });
});
