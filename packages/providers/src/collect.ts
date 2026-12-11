import type { Finish, GenerateRequest, ModelProvider, Usage } from './types';

/** `generate` for adapters that stream: joins the deltas. */
export async function collectStream(
  provider: Pick<ModelProvider, 'stream'>,
  request: GenerateRequest,
): Promise<{ text: string; finish: Finish; usage: Usage | null }> {
  let text = '';
  for await (const event of provider.stream(request)) {
    if (event.type === 'delta') text += event.text;
    else if (event.type === 'done') return { text, finish: event.finish, usage: event.usage };
  }
  return { text, finish: 'stop', usage: null };
}
