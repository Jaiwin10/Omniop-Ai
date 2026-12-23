import type { Source } from './syntax';

/**
 * How known libraries are called in other people's code. This only recognises the shape of a call:
 * Omniop contacts no provider here, and prices come from the catalogue, never from this table.
 * Paths such as `config.maxOutputTokens` lead into nested settings.
 */
export type Sdk = {
  id: string;
  /** The library as people know it. */
  name: string;
  /** Matches the thing being called, such as `client.chat.completions.create`. */
  call: RegExp;
  /** The file must import one of these for the call to count: some names are too common. */
  needs?: RegExp;
  /** The catalogue's provider id, when the library belongs to one provider. */
  provider?: string;
  kind: 'answer' | 'embedding';
  /** The model is the first value in the brackets instead of a named setting. */
  modelFirst?: boolean;
  model: string[];
  /** Settings that limit the answer's length; the first is the one to add. */
  limit: string[];
  /** The provider refuses calls without a limit, so a missing one is not worth reporting. */
  limitRequired?: boolean;
  system: string[];
  messages: string[];
  tools: string[];
  /** The provider only reuses repeated text when the code asks for it. */
  asksForCache?: boolean;
  /** Prepares a model that other code calls later. */
  setup?: boolean;
};

const chat = {
  system: [],
  messages: ['messages'],
  tools: ['tools', 'functions'],
  model: ['model'],
};
const GEMINI = {
  provider: 'google',
  kind: 'answer' as const,
  messages: ['contents'],
  model: ['model'],
};

export const SDKS: Sdk[] = [
  {
    id: 'openai-chat',
    name: 'OpenAI (chat completions)',
    call: /(^|\.)chat\.completions\.(create|parse|stream|runTools)$/,
    kind: 'answer',
    ...chat,
    limit: ['max_completion_tokens', 'max_tokens'],
  },
  {
    id: 'openai-responses',
    name: 'OpenAI (responses)',
    call: /(^|\.)responses\.(create|parse|stream)$/,
    kind: 'answer',
    model: ['model'],
    limit: ['max_output_tokens'],
    system: ['instructions'],
    messages: ['input'],
    tools: ['tools'],
  },
  {
    id: 'embeddings',
    name: 'Embeddings',
    call: /(^|\.)embeddings\.create$/,
    kind: 'embedding',
    model: ['model'],
    limit: [],
    system: [],
    messages: [],
    tools: [],
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    call: /(^|\.)messages\.(create|stream|parse)$/,
    provider: 'anthropic',
    kind: 'answer',
    model: ['model'],
    limit: ['max_tokens'],
    limitRequired: true,
    system: ['system'],
    messages: ['messages'],
    tools: ['tools'],
    asksForCache: true,
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    call: /(^|\.)models\.(generateContent|generateContentStream|generate_content|generate_content_stream)$/,
    ...GEMINI,
    limit: ['config.maxOutputTokens', 'config.max_output_tokens'],
    system: ['config.systemInstruction', 'config.system_instruction'],
    tools: ['config.tools'],
  },
  {
    id: 'gemini-model',
    name: 'Google Gemini',
    call: /(^|\.)(getGenerativeModel|GenerativeModel)$/,
    ...GEMINI,
    modelFirst: true,
    setup: true,
    limit: ['generationConfig.maxOutputTokens', 'generation_config.max_output_tokens'],
    system: ['systemInstruction', 'system_instruction'],
    tools: ['tools'],
  },
  {
    id: 'ai-sdk',
    name: 'AI SDK',
    call: /^(ai\.)?(generateText|streamText|generateObject|streamObject)$/,
    needs: /^ai$/,
    kind: 'answer',
    model: ['model'],
    limit: ['maxOutputTokens', 'maxTokens'],
    system: ['system', 'instructions'],
    messages: ['messages'],
    tools: ['tools'],
  },
  {
    id: 'litellm',
    name: 'LiteLLM',
    call: /^(litellm\.)?a?completion$/,
    needs: /^litellm$/,
    kind: 'answer',
    ...chat,
    limit: ['max_tokens', 'max_completion_tokens'],
  },
  {
    id: 'langchain',
    name: 'LangChain',
    call: /(^|\.)(ChatOpenAI|ChatAnthropic|ChatGoogleGenerativeAI|ChatVertexAI|ChatMistralAI|ChatGroq|init_chat_model|initChatModel)$/,
    kind: 'answer',
    setup: true,
    model: ['model', 'model_name', 'modelName'],
    limit: ['maxTokens', 'max_tokens', 'maxOutputTokens', 'max_output_tokens'],
    system: [],
    messages: [],
    tools: [],
  },
  {
    id: 'mistral',
    name: 'Mistral',
    call: /(^|\.)chat\.(complete|stream|complete_async|stream_async)$/,
    needs: /mistral/i,
    provider: 'mistral',
    kind: 'answer',
    ...chat,
    limit: ['maxTokens', 'max_tokens'],
  },
  {
    id: 'bedrock',
    name: 'Amazon Bedrock',
    call: /(^|\.)(ConverseCommand|ConverseStreamCommand|converse|converse_stream)$/,
    provider: 'amazon-bedrock',
    kind: 'answer',
    model: ['modelId'],
    limit: ['inferenceConfig.maxTokens'],
    system: ['system'],
    messages: ['messages'],
    tools: ['toolConfig'],
  },
];

/** Providers called by web address, without a library. */
export const HOSTS: { host: string; provider?: string; sdk: string }[] = [
  { host: 'api.openai.com/v1/responses', provider: 'openai', sdk: 'openai-responses' },
  { host: 'api.openai.com/v1/embeddings', provider: 'openai', sdk: 'embeddings' },
  { host: 'api.openai.com', provider: 'openai', sdk: 'openai-chat' },
  { host: 'api.anthropic.com', provider: 'anthropic', sdk: 'anthropic' },
  { host: 'generativelanguage.googleapis.com', provider: 'google', sdk: 'gemini' },
  { host: 'api.groq.com', provider: 'groq', sdk: 'openai-chat' },
  { host: 'api.mistral.ai', provider: 'mistral', sdk: 'openai-chat' },
  { host: 'api.deepseek.com', provider: 'deepseek', sdk: 'openai-chat' },
  { host: 'openrouter.ai', provider: 'openrouter', sdk: 'openai-chat' },
];
export const FETCHERS = /^(\$?fetch|axios|ky|got|(\w+\.)?(post|request))$/;

/** Words in a class, module or factory name that say whose model it is. */
const OWNERS: [RegExp, string][] = [
  [/groq/i, 'groq'],
  [/anthropic|claude/i, 'anthropic'],
  [/google|gemini|vertex/i, 'google'],
  [/mistral/i, 'mistral'],
  [/deepseek/i, 'deepseek'],
  [/xai|grok/i, 'xai'],
  [/bedrock/i, 'amazon-bedrock'],
  [/azure/i, 'azure'],
  [/openrouter/i, 'openrouter'],
  [/openai/i, 'openai'],
];
export const ownerOf = (name: string) => OWNERS.find(([pattern]) => pattern.test(name))?.[1];

/** Whose API an OpenAI-style call goes to: many providers accept the same calls. */
export function compatibleProvider(source: Source): string | undefined {
  const address = /base_?url\s*[:=]\s*["'`]([^"'`]+)/i.exec(source.text)?.[1];
  if (address) return HOSTS.find((h) => address.includes(h.host.split('/')[0] ?? h.host))?.provider;
  if (/base_?url\s*[:=]/i.test(source.text)) return undefined;
  const modules = [...source.modules];
  if (modules.some((m) => /groq/i.test(m))) return 'groq';
  return 'openai';
}
