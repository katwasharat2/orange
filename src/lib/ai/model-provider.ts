export type ModelRequest = {
  instructions: string;
  source: string;
  responseSchema: Record<string, unknown>;
};

export interface ModelProvider {
  generate(request: ModelRequest, signal: AbortSignal): Promise<unknown>;
}

export class InvalidModelOutputError extends Error {}
