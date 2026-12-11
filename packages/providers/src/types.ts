/** A function the model may ask Omniop to run; `parameters` is a JSON Schema object. */
export type ToolSpec = { name: string; description: string; parameters: Record<string, unknown> };

/** A function call the model asked for. */
export type ToolCall = { id: string; name: string; args: Record<string, unknown> };

/** What a function returned, as text (usually JSON). */
export type ToolResult = { id: string; name: string; content: string };

/**
 * One turn of a conversation. A model turn that asked for tools carries its `toolCalls` and the
 * adapter's opaque `replay` (whatever that provider needs sent back, e.g. thought signatures);
 * the next user turn carries the `toolResults`. `text` always holds the turn's full text, so
 * size bounds count tool results too.
 */
export type ChatTurn = {
  role: 'user' | 'assistant';
  text: string;
  toolCalls?: ToolCall[];
  toolResults?: ToolResult[];
  replay?: unknown;
};

export type GenerateRequest = {
  model: string;
  system?: string;
  turns: ChatTurn[];
  maxOutputTokens: number;
  temperature?: number;
  /** `json` asks the provider for JSON output (callers still validate it). */
  responseFormat?: 'text' | 'json';
  /** Functions the model may call; adapters that do not support tools ignore them. */
  tools?: ToolSpec[];
  signal?: AbortSignal;
};

/** Token counts as billed. `outputTokens` includes any thinking tokens. */
export type Usage = { inputTokens: number; outputTokens: number; cachedInputTokens: number };

export type Finish = 'stop' | 'length' | 'refused';

export type StreamEvent =
  | { type: 'delta'; text: string }
  /** The model wants these functions run before it answers; sent just before `done`. */
  | { type: 'tool_calls'; calls: ToolCall[]; replay?: unknown }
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
