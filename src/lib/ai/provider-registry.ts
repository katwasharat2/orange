import "server-only";

import type {
  AdapterOptions,
  OutputMode,
  ProviderAdapter,
} from "@/lib/ai/model-provider";
import { createAnthropicAdapter } from "@/lib/ai/providers/anthropic-provider";
import { createChatCompletionsAdapter } from "@/lib/ai/providers/chat-completions-provider";
import { createGeminiAdapter } from "@/lib/ai/providers/gemini-provider";
import { createOllamaAdapter } from "@/lib/ai/providers/ollama-provider";

type ProviderDefinition = {
  label: string;
  processingLabel?: string;
  apiKeyVariable?: string;
  endpoint?: { variable: string; defaultUrl: string };
  defaultOutputMode: OutputMode;
  supportedOutputModes?: OutputMode[];
  create: (config: AdapterOptions) => ProviderAdapter;
};

const registry = {
  gemini: {
    label: "Google Gemini",
    apiKeyVariable: "GEMINI_API_KEY",
    defaultOutputMode: "schema",
    create: createGeminiAdapter,
  },
  openai: {
    label: "OpenAI",
    apiKeyVariable: "OPENAI_API_KEY",
    defaultOutputMode: "schema",
    create: (config) =>
      createChatCompletionsAdapter(
        {
          url: "https://api.openai.com/v1/chat/completions",
          tokenParameter: "max_completion_tokens",
        },
        config,
      ),
  },
  groq: {
    label: "Groq",
    apiKeyVariable: "GROQ_API_KEY",
    defaultOutputMode: "json",
    create: (config) =>
      createChatCompletionsAdapter(
        {
          url: "https://api.groq.com/openai/v1/chat/completions",
          tokenParameter: "max_completion_tokens",
        },
        config,
      ),
  },
  mistral: {
    label: "Mistral",
    apiKeyVariable: "MISTRAL_API_KEY",
    defaultOutputMode: "schema",
    create: (config) =>
      createChatCompletionsAdapter(
        {
          url: "https://api.mistral.ai/v1/chat/completions",
          tokenParameter: "max_tokens",
        },
        config,
      ),
  },
  anthropic: {
    label: "Anthropic Claude",
    apiKeyVariable: "ANTHROPIC_API_KEY",
    defaultOutputMode: "schema",
    supportedOutputModes: ["schema", "prompt"],
    create: createAnthropicAdapter,
  },
  openrouter: {
    label: "OpenRouter",
    processingLabel: "OpenRouter and its selected upstream provider",
    apiKeyVariable: "OPENROUTER_API_KEY",
    defaultOutputMode: "schema",
    create: (config) =>
      createChatCompletionsAdapter(
        {
          url: "https://openrouter.ai/api/v1/chat/completions",
          tokenParameter: "max_tokens",
          parameters: {
            provider: { require_parameters: true, allow_fallbacks: false },
          },
        },
        config,
      ),
  },
  ollama: {
    label: "Ollama",
    endpoint: {
      variable: "OLLAMA_BASE_URL",
      defaultUrl: "http://localhost:11434",
    },
    defaultOutputMode: "schema",
    create: createOllamaAdapter,
  },
} satisfies Record<string, ProviderDefinition>;

export type ProviderName = keyof typeof registry;

export function isProviderName(value: string): value is ProviderName {
  return Object.hasOwn(registry, value);
}

export function providerDefinition(name: ProviderName): ProviderDefinition {
  return registry[name];
}
