export type ChatTurn = { role: 'user' | 'assistant'; text: string };

export type GenerateRequest = {
  model: string;
  system?: string;
  turns: ChatTurn[];
  maxOutputTokens: number;
  temperature?: number;
  /** `json` asks the provider for JSON output (callers still validate it). */
  responseFormat?: 'text' | 'json';
  signal?: AbortSignal;
};

/** Token counts as billed. `outputTokens` includes any thinking tokens. */
export type Usage = { inputTokens: number; outputTokens: number; cachedInputTokens: number };

export type Finish = 'stop' | 'length' | 'refused';

export type StreamEvent =
  | { type: 'delta'; text: string }
  | { type: 'done'; finish: Finish; usage: Usage | null };

/**
 * The only way Omniop talks to a model. Provider-specific behaviour (SDK calls, reasoning
 * settings, refusal and usage fields) stays inside each adapter.
 */
export interface ModelProvider {
  /** Registry provider id, e.g. `google`. */
  readonly id: string;
  stream(request: GenerateRequest): AsyncIterable<StreamEvent>;
  generate(
    request: GenerateRequest,
  ): Promise<{ text: string; finish: Finish; usage: Usage | null }>;
  health(): Promise<boolean>;
}
