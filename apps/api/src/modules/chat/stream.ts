import type { ChatMessage } from '@omniop/contracts';
import type { Database } from '@omniop/db';
import {
  type ChatTurn,
  type Finish,
  type ModelProvider,
  ProviderError,
  type Usage,
} from '@omniop/providers';
import type { SpendGuard } from '@omniop/spend';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { MAX_OUTPUT_TOKENS, SYSTEM_PROMPT } from './prompt';
import { getMessage, messageView, updateMessage } from './store';

export type ErrorCode = 'provider_busy' | 'provider_failed';

const BUSY = new Set(['rate_limited', 'unavailable', 'timeout']);
/**
 * How often the text so far is saved while a reply streams (KI-38). If the API stops mid-reply,
 * at most this much of the reply is lost; the rest is shown as cut off.
 */
export const PARTIAL_SAVE_MS = 2_000;
const MESSAGES: Record<ErrorCode, string> = {
  provider_busy: 'The AI provider is busy right now. Please try again in a moment.',
  provider_failed: 'The reply could not be finished. Please try again.',
};

/** Opens a server-sent event stream on a hijacked reply. */
export function openEventStream(request: FastifyRequest, reply: FastifyReply) {
  reply.hijack();
  reply.raw.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    connection: 'keep-alive',
    'x-accel-buffering': 'no',
    'x-content-type-options': 'nosniff',
    'x-request-id': request.id,
  });
  const send = (event: string, data: unknown) => {
    if (!reply.raw.writableEnded && !reply.raw.destroyed) {
      reply.raw.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    }
  };
  const end = () => {
    if (!reply.raw.writableEnded) reply.raw.end();
  };
  return { send, end };
}

/**
 * Streams one assistant reply into an already-saved `streaming` message, then records how it
 * ended and what it cost. A closed connection aborts the provider call; since aborting is
 * client-side only (the provider may keep generating and charge for it), a stopped reply is
 * settled at its reserved worst case, marked as an estimate.
 */
export async function streamReply(input: {
  request: FastifyRequest;
  reply: FastifyReply;
  db: Database;
  provider: ModelProvider;
  guard: SpendGuard;
  model: string;
  workspaceId: string;
  turns: ChatTurn[];
  inputBound: number;
  spendId: string;
  assistantMessageId: string;
  start: Record<string, unknown>;
  /** Overrides PARTIAL_SAVE_MS (tests). */
  partialSaveMs?: number;
}): Promise<void> {
  const { db, workspaceId, assistantMessageId: id, guard, spendId } = input;
  const events = openEventStream(input.request, input.reply);
  const controller = new AbortController();
  input.reply.raw.on('close', () => {
    if (!input.reply.raw.writableFinished) controller.abort();
  });
  const worstCase: Usage = {
    inputTokens: input.inputBound,
    outputTokens: MAX_OUTPUT_TOKENS,
    cachedInputTokens: 0,
  };
  const finished = async () => {
    const row = await getMessage(db, workspaceId, id);
    return row ? messageView(row) : null;
  };

  events.send('start', input.start);
  let text = '';
  let finish: Finish = 'stop';
  let usage: Usage | null = null;

  // Partial saves run one at a time and never after the final save, so they cannot overwrite it.
  const saveEveryMs = input.partialSaveMs ?? PARTIAL_SAVE_MS;
  let saved = '';
  let lastSave = Date.now();
  let saving: Promise<unknown> = Promise.resolve();
  const savePartial = () => {
    if (text === saved || Date.now() - lastSave < saveEveryMs) return;
    lastSave = Date.now();
    const snapshot = text;
    saving = saving
      .then(() => updateMessage(db, workspaceId, id, { content: snapshot }))
      .then(
        () => {
          saved = snapshot;
        },
        // A failed partial save is not worth ending the reply over; the final save follows.
        () => undefined,
      );
  };
  const settled = () => saving;
  try {
    for await (const event of input.provider.stream({
      model: input.model,
      system: SYSTEM_PROMPT,
      turns: input.turns,
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      signal: controller.signal,
    })) {
      if (event.type === 'delta') {
        text += event.text;
        events.send('delta', { text: event.text });
        savePartial();
        continue;
      }
      finish = event.finish;
      usage = event.usage;
      break;
    }
    // A stream that ends without reporting how is treated as complete, priced at the worst case.
    await settled();
    await updateMessage(db, workspaceId, id, {
      content: text,
      status: finish === 'refused' ? 'refused' : 'complete',
      errorCode:
        finish === 'refused' ? 'reply_refused' : finish === 'length' ? 'length_limit' : null,
    });
    await guard.settle(spendId, usage ?? worstCase, { estimated: usage === null });
    events.send('done', { message: (await finished()) satisfies ChatMessage | null });
  } catch (error) {
    const kind = error instanceof ProviderError ? error.kind : 'unknown';
    await settled();
    if (kind === 'aborted' || controller.signal.aborted) {
      await updateMessage(db, workspaceId, id, {
        content: text,
        status: 'stopped',
        errorCode: null,
      });
      await guard.settle(spendId, worstCase, { estimated: true });
      return;
    }
    const code: ErrorCode = BUSY.has(kind) ? 'provider_busy' : 'provider_failed';
    input.request.log.warn({ kind }, 'chat reply failed');
    await updateMessage(db, workspaceId, id, { content: text, status: 'failed', errorCode: code });
    await guard.fail(spendId, error instanceof ProviderError ? error.usage : null);
    events.send('error', { code, message: MESSAGES[code], messageId: id });
  } finally {
    events.end();
  }
}
