export type ExtractionSources = { notes: string; resume?: string };

export type ModelRequest = {
  instructions: string;
  sources: ExtractionSources;
  responseSchema: Record<string, unknown>;
  validateOutput?: (value: unknown) => boolean;
};

export interface ModelProvider {
  generate(request: ModelRequest, signal: AbortSignal): Promise<unknown>;
}

export type OutputMode = "schema" | "json" | "prompt";

export type AdapterOptions = {
  model: string;
  apiKey?: string;
  baseUrl?: string;
  outputMode: OutputMode;
  maxOutputTokens: number;
};

export type AdapterResult = {
  text: string;
  inputTokens?: number;
  outputTokens?: number;
};

export type ProviderAdapter = (
  request: ModelRequest,
  signal: AbortSignal,
) => Promise<AdapterResult>;
