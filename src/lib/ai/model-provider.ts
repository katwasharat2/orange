export type ExtractionSources = { notes: string; resume?: string };

export type ModelRequest = {
  instructions: string;
  sources: ExtractionSources;
  responseSchema: Record<string, unknown>;
};

export interface ModelProvider {
  generate(request: ModelRequest, signal: AbortSignal): Promise<unknown>;
}

export class InvalidModelOutputError extends Error {}
