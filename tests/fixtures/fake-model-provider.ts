import type { ModelProvider } from "@/lib/ai/model-provider";

export function fakeModelProvider(output: unknown): ModelProvider {
  return { generate: async () => output };
}
