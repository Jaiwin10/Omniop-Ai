import type { ChatMessage } from '@omniop/contracts';
import { splitFollowUps } from '@omniop/contracts';
import type { Database } from '@omniop/db';
import {
  type ChatTurn,
  type Finish,
  type ModelProvider,
  ProviderError,
  type ToolCall,
  type ToolSpec,
  type Usage,
} from '@omniop/providers';
import type { SpendGuard } from '@omniop/spend';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { MAX_OUTPUT_TOKENS, SYSTEM_PROMPT } from './prompt';
import { getMessage, messageView, updateMessage } from './store';
import { TOOL_RESULT_MAX_BYTES } from './tools';

export type ErrorCode = 'provider_busy' | 'provider_failed';

const BUSY = new Set(['rate_limited', 'unavailable', 'timeout']);
/**
 * Waits before trying a busy round again (KI-96). Google's free plan often answers "busy" for a
 * moment; giving up at once cut replies off halfway. After these, the reply fails as before.
 */
export const BUSY_RETRY_DELAYS_MS = process.env.VITEST ? [0, 0, 0] : [2_000, 5_000, 15_000];

function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (ms === 0 || signal.aborted) return resolve();
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      resolve();
    });
  });
}
/**
 * How often the text so far is saved while a reply streams (KI-38). If the API stops mid-reply,
 * at most this much of the reply is lost; the rest is shown as cut off.
 */
export const PARTIAL_SAVE_MS = 2_000;

/** Rounds in which the model may look things up before it must answer, and lookups per round. */
export const MAX_TOOL_ROUNDS = 2;
export const MAX_CALLS_PER_ROUND = 3;
const PER_TURN = 16;
const TOO_MANY = JSON.stringify({
  error: `At most ${MAX_CALLS_PER_ROUND} lookups at once; ask for fewer.`,
});

/** The catalogue tools a reply may use (absent: a plain reply). */
export type ReplyTools = { specs: ToolSpec[]; run: (call: ToolCall) => Promise<string> };

/**
 * The most a reply can cost, so the spend guard can reserve it before streaming: every round
 * resends the conversation, the tool definitions, and everything earlier rounds added (the
 * model's own output, then at most MAX_CALLS_PER_ROUND results of at most TOOL_RESULT_MAX_BYTES).
 * Bytes stand in for tokens (a token is at least one byte).
 */
export function replyBounds(conversationBound: number, tools?: Pick<ReplyTools, 'specs'>) {
  if (!tools) return { inputTokens: conversationBound, outputTokens: MAX_OUTPUT_TOKENS };
  const rounds = MAX_TOOL_ROUNDS + 1;
  const specs = Buffer.byteLength(JSON.stringify(tools.specs));
  const added =
    MAX_OUTPUT_TOKENS + 2 * PER_TURN + MAX_CALLS_PER_ROUND * (TOOL_RESULT_MAX_BYTES + PER_TURN);
  const triangle = (MAX_TOOL_ROUNDS * rounds) / 2;
  return {
    inputTokens: rounds * (conversationBound + specs) + triangle * added,
    outputTokens: rounds * MAX_OUTPUT_TOKENS,
  };
}

/**
 * Added to the instructions for the last round of a reply that used its lookups. Without it,
 * Gemini kept asking for lookups it could no longer make and ended the reply with no words
 * (KI-105).
 */
export const FINAL_ROUND_NOTE =
  'You have used every lookup for this reply. Answer now in plain words, using only the facts the lookups above returned. If something could not be checked, say so briefly. Do not ask for more lookups.';

const addUsage = (a: Usage, b: Usage): Usage => ({
  inputTokens: a.inputTokens + b.inputTokens,
  outputTokens: a.outputTokens + b.outputTokens,
  cachedInputTokens: a.cachedInputTokens + b.cachedInputTokens,
});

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
  /** The reservation's bounds (replyBounds); a reply that ends unpriced is settled at them. */
  bounds: { inputTokens: number; outputTokens: number };
  tools?: ReplyTools;
  /** The system prompt (default SYSTEM_PROMPT); a project conversation adds planning instructions. */
  system?: string;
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
  const worstCase: Usage = { ...input.bounds, cachedInputTokens: 0 };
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
    const turns = [...input.turns];
    let total: Usage = { inputTokens: 0, outputTokens: 0, cachedInputTokens: 0 };
    let priced = true;
    for (let round = 0; ; round += 1) {
      const offered = input.tools && round < MAX_TOOL_ROUNDS ? input.tools : undefined;
      const roundStart = text.length;
      let calls: ToolCall[] = [];
      let replay: unknown;
      let roundUsage: Usage | null = null;
      for (let attempt = 0; ; attempt += 1) {
        try {
          for await (const event of input.provider.stream({
            model: input.model,
            system:
              input.tools && !offered
                ? `${input.system ?? SYSTEM_PROMPT}\n\n${FINAL_ROUND_NOTE}`
                : (input.system ?? SYSTEM_PROMPT),
            turns,
            maxOutputTokens: MAX_OUTPUT_TOKENS,
            ...(offered ? { tools: offered.specs } : {}),
            signal: controller.signal,
          })) {
            if (event.type === 'delta') {
              // Text from an earlier lookup round ("Let me check…") stays, as its own paragraph.
              const gap = text.length > 0 && text.length === roundStart ? '\n\n' : '';
              text += gap + event.text;
              events.send('delta', { text: gap + event.text });
              savePartial();
              continue;
            }
            if (event.type === 'tool_calls') {
              calls = event.calls;
              replay = event.replay;
              continue;
            }
            finish = event.finish;
            roundUsage = event.usage;
            break;
          }
          break;
        } catch (error) {
          const kind = error instanceof ProviderError ? error.kind : 'unknown';
          const delay = BUSY_RETRY_DELAYS_MS[attempt];
          if (!BUSY.has(kind) || delay === undefined || controller.signal.aborted) throw error;
          input.request.log.info({ kind, attempt: attempt + 1 }, 'provider busy; trying again');
          if (text.length > roundStart) {
            // The cut-off attempt's text is replaced by the retry's; its tokens are unknown, so
            // the reply is settled at its reserved worst case.
            text = text.slice(0, roundStart);
            events.send('rewind', { length: roundStart });
            priced = false;
          }
          calls = [];
          await pause(delay, controller.signal);
        }
      }
      if (roundUsage) total = addUsage(total, roundUsage);
      else priced = false;
      if (!offered || calls.length === 0) break;
      const results =
        calls.length > MAX_CALLS_PER_ROUND
          ? calls.map((call) => ({ id: call.id, name: call.name, content: TOO_MANY }))
          : await Promise.all(
              calls.map(async (call) => {
                events.send('lookup', { tool: call.name });
                return { id: call.id, name: call.name, content: await offered.run(call) };
              }),
            );
      turns.push(
        { role: 'assistant', text: text.slice(roundStart), toolCalls: calls, replay },
        {
          role: 'user',
          text: results.map((r) => r.content).join('\n'),
          toolResults: results,
        },
      );
    }
    usage = priced ? total : null;
    await settled();
    // Only the suggested next questions, with no answer, counts as blank too.
    if (finish !== 'refused' && splitFollowUps(text).text.trim() === '') {
      // The model ended without a word (seen with Gemini Flash-Lite, KI-105). A blank is never
      // shown as an answer: the reply fails, so the person sees why and can try again.
      input.request.log.warn({ finish }, 'chat reply was empty');
      await updateMessage(db, workspaceId, id, {
        content: '',
        status: 'failed',
        errorCode: 'provider_failed',
      });
      await guard.settle(spendId, usage ?? worstCase, { estimated: usage === null });
      events.send('error', {
        code: 'provider_failed',
        message: MESSAGES.provider_failed,
        messageId: id,
      });
      return;
    }
    // A stream that ends without reporting how is treated as complete, priced at the worst case.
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
