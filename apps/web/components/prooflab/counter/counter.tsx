'use client';

import {
  type Assumption,
  type BlueprintView,
  COUNTER,
  CounterSession,
  CounterState,
  type CounterTry,
  TaskSet,
} from '@omniop/contracts';
import { fromNano, toNano } from '@omniop/spend/money';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { z } from 'zod';
import { type ApiResult, apiRequest, serverMessage } from '../../../lib/api';
import { en } from '../../../lib/i18n/en';
import { formatUsd } from '../../../lib/money';
import { rateNote, useMoney } from '../../money-provider';
import { KeysPanel } from '../keys';
import { volumeOf } from '../scale';
import { UseInPlan } from '../use-in-plan';
import { Answer, Bubble } from './bubble';
import { Character, type Mood } from './cast';
import { lessonOf, priceRank } from './copy';
import styles from './counter.module.css';
import { Correct, Notice, Slip } from './dock';
import { useEyes } from './eyes';
import { ding, keepSound, soundWanted } from './sound';

const t = en.prooflab.counter;
const Ideas = z.object({ taskSet: TaskSet.nullable() });
const POLL_MS = 700;
const FALLBACK_ANSWERS = 10_000;
const LONG_QUESTION = 60;
const count = new Intl.NumberFormat('en');
const names = (n: number) => t.names.slice(0, n);

type Doing = { kind: 'ask'; text: string; before: number } | { kind: 'teach'; seats: number[] };
type Panel = { kind: 'correct'; seat: number } | { kind: 'key'; text: string; more: boolean };
type Problem = { code: string; text: string };

/**
 * ProofLab as a counter (ADR-076): the person plays a customer, three real models answer behind
 * masks, and the person corrects them with notes until they decide who gets the job. Every answer,
 * mark and note is stored as it happens, so a reload carries on where it was.
 */
export function Counter({
  projectId,
  assumptions,
  prefer,
  onPlanChange,
  onDetails,
}: {
  projectId: string;
  assumptions: Assumption[];
  /** The plan's own models, who apply first. */
  prefer: { providerId: string; modelKey: string }[];
  onPlanChange?: (view: BlueprintView) => void;
  /** Opens the detailed test on this round's answers. */
  onDetails: () => void;
}) {
  const url = `/v1/projects/${projectId}/prooflab/counter`;
  const { about, currency, rates } = useMoney();
  const [session, setSession] = useState<CounterSession | null>(null);
  const [ready, setReady] = useState(false);
  const [text, setText] = useState('');
  const [doing, setDoing] = useState<Doing | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [ideas, setIdeas] = useState<string[]>([]);
  const [idea, setIdea] = useState<'none' | 'working' | 'failed'>('none');
  const [sure, setSure] = useState(false);
  const [sound, setSound] = useState(true);
  const [said, setSaid] = useState('');
  const [played, setPlayed] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const wall = useRef<HTMLUListElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  /** Goes up with every finished action, so a slower look at the server never undoes it. */
  const version = useRef(0);

  const turns = session?.turns ?? [];
  const turn = turns.at(-1);
  const at = turns.length - 1;
  const waiting = turns.some((q) => q.answers.some((a) => a.at(-1)?.status === 'pending'));
  const busy = doing !== null || waiting;
  const reveal = session?.reveal ?? null;
  const seats = session?.seats ?? COUNTER.seats;
  const asking = doing?.kind === 'ask' && turns.length <= doing.before ? doing.text : null;
  const lookAt = useEyes(stage, busy);
  const bell = useCallback(
    (frequency?: number, volume?: number) => {
      if (sound) ding(frequency, volume);
    },
    [sound],
  );

  const refresh = useCallback(async () => {
    const seen = version.current;
    const result = await apiRequest(url, {}, CounterState);
    if (result.ok && seen === version.current) setSession(result.data.session);
  }, [url]);

  useEffect(() => {
    setSound(soundWanted());
    void refresh().then(() => setReady(true));
    // The project's own examples are the best questions to start from.
    void apiRequest(`/v1/projects/${projectId}/prooflab/set`, {}, Ideas).then((result) => {
      if (result.ok) setIdeas(result.data.taskSet?.cases.map((c) => c.input) ?? []);
    });
  }, [projectId, refresh]);

  // Answers come one by one: look while anyone is still thinking, also after a reload.
  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => void refresh(), POLL_MS);
    return () => clearInterval(timer);
  }, [busy, refresh]);

  const explain = (result: ApiResult<unknown>): Problem => {
    const code = result.ok ? '' : result.code;
    return { code, text: t.errors[code] ?? serverMessage(result) ?? t.errors.generic ?? '' };
  };

  /** Does one thing on the server and shows the round as it is afterwards. */
  async function act(path: string, json: object, method = 'POST') {
    setProblem(null);
    const result = await apiRequest(
      `${url}${path}`,
      method === 'DELETE' ? { method } : { method, json },
      CounterSession,
    );
    version.current += 1;
    if (result.ok) setSession(result.data);
    else {
      setProblem(explain(result));
      // The answer may have been lost on the way back: show what the server has.
      await refresh();
    }
    return result;
  }

  async function send(question: string) {
    if (busy) return;
    setPlayed(true);
    setPanel(null);
    setSure(false);
    bell();
    setDoing({ kind: 'ask', text: question, before: turns.length });
    if (session?.status !== 'open') {
      const opened = await act('', { prefer });
      if (!opened.ok) {
        setDoing(null);
        setText(question);
        if (opened.code === 'missing_key' || opened.code === 'too_few_models') {
          setProblem(null);
          setPanel({ kind: 'key', text: question, more: opened.code === 'too_few_models' });
        }
        return;
      }
    }
    const asked = await act('/ask', { text: question });
    setDoing(null);
    setText(asked.ok ? '' : question);
    if (asked.ok) setSaid(t.announce.answered);
  }

  async function teach(seat: number, note: string | null, others: number[]) {
    const who = [seat, ...others];
    setPanel(null);
    if (note) {
      bell(220, 0.1);
      setDoing({ kind: 'teach', seats: who });
    }
    const taught = await act('/teach', { turn: at, seats: who, ...(note ? { note } : {}) });
    setDoing(null);
    if (taught.ok && note) {
      setSaid(t.announce.again);
      bell(1320, 0.06);
    }
  }

  async function retry(seat: number) {
    setDoing({ kind: 'teach', seats: [seat] });
    await act('/retry', { turn: at, seat });
    setDoing(null);
  }

  async function finish() {
    setPanel(null);
    const done = await act('/finish', {});
    if (!done.ok) return;
    title.current?.focus();
    title.current?.scrollIntoView?.({ block: 'center' });
    bell(1320);
    setTimeout(() => bell(1980), 160);
  }

  async function restart() {
    if (session?.status === 'open' && !sure) return setSure(true);
    setSure(false);
    setPanel(null);
    await act('', { prefer, restart: true });
  }

  async function findIdeas() {
    setIdea('working');
    const result = await apiRequest(
      `/v1/projects/${projectId}/prooflab/set/draft`,
      { method: 'POST', json: {} },
      Ideas,
    );
    const found = result.ok ? (result.data.taskSet?.cases.map((c) => c.input) ?? []) : [];
    setIdeas((now) => [...now, ...found]);
    setIdea(found.length > 0 ? 'none' : 'failed');
  }

  /** Before hiring: the notes and questions join the project, so the real product gets them. */
  async function keep(): Promise<string | null> {
    const kept = await act('/keep', {});
    return kept.ok ? null : explain(kept).text;
  }

  // Their eyes: up at the question while they think, at the wall when a note goes up, at the winner.
  const pins = session?.notes.length ?? 0;
  useEffect(() => {
    if (pins > 0) lookAt(wall.current?.lastElementChild);
  }, [pins, lookAt]);
  useEffect(() => {
    if (asking) lookAt(title.current);
  }, [asking, lookAt]);
  const winner = reveal?.winner ?? null;
  useEffect(() => {
    if (winner !== null) lookAt(stage.current?.querySelector(`[data-figure="${winner}"]`));
  }, [winner, lookAt]);

  const thinks = (seat: number, tries: CounterTry[] | undefined) =>
    asking !== null ||
    tries?.at(-1)?.status === 'pending' ||
    (doing?.kind === 'teach' && doing.seats.includes(seat) && !answeredAgain(seat));
  /** While teaching: this seat's new answer is already in. */
  const teachStart = useRef<number[]>([]);
  if (doing?.kind !== 'teach') {
    teachStart.current = (turn?.answers ?? []).map((a) => a.length);
  }
  function answeredAgain(seat: number) {
    const now = turn?.answers[seat];
    return (
      now !== undefined &&
      now.length > (teachStart.current[seat] ?? 0) &&
      now.at(-1)?.status !== 'pending'
    );
  }

  function moodOf(seat: number): Mood {
    if (reveal) {
      return winner === seat
        ? { mouth: 'big', act: 'hop' }
        : { mouth: 'flat', act: 'none', lid: 0.25 };
    }
    const tries = turn?.answers[seat];
    if (thinks(seat, tries)) return { mouth: 'flat', act: 'think' };
    if (panel?.kind === 'correct' && panel.seat === seat) {
      return { mouth: 'flat', act: 'oops', lid: 0.35 };
    }
    const last = tries?.at(-1);
    if (last?.status === 'failed') return { mouth: 'sad', act: 'none', lid: 0.45 };
    if (last?.wrong) return { mouth: 'sad', act: 'none', lid: 0.35 };
    if (tries && tries.length > 1) return { mouth: 'smile', act: 'hop' };
    return { mouth: 'smile', act: 'none' };
  }

  const question = asking ?? turn?.text ?? null;
  const headline = reveal
    ? winner === null
      ? t.reveal.nobody
      : t.reveal.gets(t.names[winner] ?? '')
    : question === null
      ? t.title
      : `“${question}”`;
  const lede = reveal
    ? lessonOf(reveal)
    : question === null
      ? t.lede
      : busy
        ? ''
        : turns.length >= COUNTER.minTurns
          ? t.judgeMore
          : t.judge;

  const unused = useMemo(() => {
    const asked = new Set(session?.turns.map((q) => q.text));
    const short = ideas.filter((i) => i.length <= 160 && !asked.has(i));
    return [...new Set(short)].slice(0, 3);
  }, [ideas, session]);

  const volume = volumeOf(assumptions);
  const answers = volume?.calls ?? FALLBACK_ANSWERS;
  const ranks = reveal ? priceRank(reveal) : [];
  const hired = reveal && winner !== null ? reveal.seats[winner] : undefined;
  const limitStep = formatUsd(COUNTER.limitUsd);

  return (
    // Always the dark stage, so the design tokens inside it resolve to the dark theme too.
    <div ref={stage} data-theme="dark" className={styles.stage} aria-busy={busy}>
      <div className={styles.room}>
        <div className={styles.bar}>
          <span>
            {session && session.spentUsd !== fromNano(0n)
              ? t.spent(formatUsd(session.spentUsd), formatUsd(session.limitUsd))
              : null}
          </span>
          <span className={styles.row}>
            {turns.length > 0 && !reveal ? (
              <button
                type="button"
                className={styles.quiet}
                disabled={busy}
                onClick={() => void restart()}
              >
                {sure ? t.restartSure : t.restart}
              </button>
            ) : null}
            <button
              type="button"
              className={styles.quiet}
              onClick={() => {
                keepSound(!sound);
                setSound(!sound);
              }}
            >
              {sound ? t.soundOn : t.soundOff}
            </button>
          </span>
        </div>

        <div className={styles.top}>
          <h3
            ref={title}
            tabIndex={-1}
            data-long={(!reveal && (question?.length ?? 0) > LONG_QUESTION) || undefined}
          >
            {headline}
          </h3>
          <p>{lede}</p>
        </div>

        <ul ref={wall} className={styles.wall} aria-label={t.wall}>
          {(session?.notes ?? []).map((note, i) => (
            <li key={note} className={styles.pin}>
              <span>{note}</span>
              {reveal ? (
                <i aria-hidden="true" className="w-3.5" />
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  aria-label={t.takeDown(note)}
                  onClick={() => void act(`/notes/${i}`, {}, 'DELETE')}
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>

        <div className={styles.cast} data-seats={seats}>
          {names(seats).map((name, seat) => {
            const tries = turn?.answers[seat];
            const result = reveal?.seats[seat];
            const rank = ranks[seat];
            return (
              <div key={name} style={{ display: 'contents' }}>
                {result ? (
                  <div
                    className={styles.card}
                    data-seat={seat}
                    data-won={winner === seat || undefined}
                  >
                    {t.reveal.was(name)}
                    <b>{result.displayName}</b>
                    {rank ? t.reveal.ranks[rank] : null}
                    {toNano(result.perAnswerUsd) > 0n ? (
                      <>
                        <strong>
                          {about(fromNano(toNano(result.perAnswerUsd) * BigInt(answers)))}
                        </strong>
                        {t.reveal.monthly(count.format(answers))}
                      </>
                    ) : (
                      <strong>{t.reveal.noPrice}</strong>
                    )}
                    <em>
                      {t.reveal.firstTime(result.first, reveal?.total ?? 0)}
                      <br />
                      {t.reveal.atEnd(result.final, reveal?.total ?? 0)}
                    </em>
                  </div>
                ) : question === null ? (
                  <Bubble seat={seat} name={name} plain>
                    <p className={styles.said}>{t.hello[seat]}</p>
                  </Bubble>
                ) : (
                  <Answer
                    key={`${at}-${asking === null}`}
                    seat={seat}
                    name={name}
                    tries={thinks(seat, tries) ? [] : (tries ?? [])}
                    busy={busy}
                    onWrong={() => {
                      setProblem(null);
                      setPlayed(true);
                      setPanel({ kind: 'correct', seat });
                    }}
                    onRetry={() => void retry(seat)}
                  />
                )}
                <Character
                  seat={seat}
                  name={name}
                  mood={moodOf(seat)}
                  won={winner === seat}
                  lost={reveal !== null && winner !== seat}
                />
              </div>
            );
          })}
        </div>

        <div className={styles.counter}>
          {problem ? (
            <Notice>
              <p>{problem.text}</p>
              {problem.code === 'over_limit' ? (
                <button
                  type="button"
                  className={styles.pick}
                  onClick={() => void act('/limit', {})}
                >
                  {t.allow(limitStep)}
                </button>
              ) : null}
            </Notice>
          ) : null}
          {reveal ? (
            <>
              <div className={styles.row} data-tight="">
                {hired && reveal ? (
                  <UseInPlan
                    projectId={projectId}
                    runId={reveal.runId}
                    model={hired}
                    label={t.reveal.hire(t.names[winner ?? 0] ?? '')}
                    before={keep}
                    {...(onPlanChange ? { onPlanChange } : {})}
                  />
                ) : null}
              </div>
              {reveal.kept ? <p className={styles.small}>{t.reveal.keeping}</p> : null}
              <div className={styles.row}>
                <button type="button" className={styles.quiet} onClick={onDetails}>
                  {t.reveal.details}
                </button>
                <button type="button" className={styles.quiet} onClick={() => void restart()}>
                  {t.restart}
                </button>
              </div>
              <p className={styles.small}>
                {t.reveal.how(volume !== null)} {rateNote(currency, rates)}
              </p>
            </>
          ) : panel?.kind === 'key' ? (
            <div className={styles.keys}>
              <p className={styles.ask}>{t.key.title}</p>
              <p className={styles.small}>{panel.more ? t.key.more : t.key.body(limitStep)}</p>
              <KeyStep onReady={() => void send(panel.text)} />
              <button type="button" className={styles.quiet} onClick={() => setPanel(null)}>
                {t.key.later}
              </button>
            </div>
          ) : panel?.kind === 'correct' && turn ? (
            <Correct
              key={panel.seat}
              name={t.names[panel.seat] ?? ''}
              marked={turn.answers[panel.seat]?.at(-1)?.wrong ?? false}
              others={names(seats).flatMap((name, seat) =>
                seat !== panel.seat && turn.answers[seat]?.at(-1)?.status === 'done'
                  ? [{ seat, name }]
                  : [],
              )}
              onTeach={(note, others) => void teach(panel.seat, note, others)}
              onFine={() => {
                setPanel(null);
                void act('/fine', { turn: at, seat: panel.seat });
              }}
              onBack={() => setPanel(null)}
            />
          ) : busy && asking === null ? (
            <p className={styles.ask}>
              {doing?.kind === 'teach'
                ? (session?.notes.length ?? 0) > 0
                  ? t.tryingAgain(doing.seats.map((s) => t.names[s]).join(', '))
                  : t.steppingIn(doing.seats.map((s) => t.names[s]).join(', '))
                : t.theyThink}
            </p>
          ) : (
            <>
              {turns.length < COUNTER.turns ? (
                <Slip
                  value={asking ?? text}
                  onChange={setText}
                  onSend={(question) => void send(question)}
                  asked={turns.length > 0}
                  sent={asking !== null || !ready}
                  focus={played && !busy}
                />
              ) : null}
              {asking === null && ready ? (
                <div className={styles.row}>
                  {turns.length < COUNTER.minTurns
                    ? unused.map((i) => (
                        <button
                          key={i}
                          type="button"
                          className={`${styles.quiet} ${styles.idea}`}
                          onClick={() => void send(i)}
                        >
                          {i}
                        </button>
                      ))
                    : null}
                  {unused.length === 0 && idea !== 'failed' ? (
                    <button
                      type="button"
                      className={styles.quiet}
                      disabled={idea === 'working'}
                      onClick={() => void findIdeas()}
                    >
                      {idea === 'working' ? t.ideasWorking : t.ideas}
                    </button>
                  ) : null}
                  {idea === 'failed' ? <span role="status">{t.ideasFailed}</span> : null}
                  {turns.length >= COUNTER.minTurns ? (
                    <button type="button" className={styles.go} onClick={() => void finish()}>
                      {t.finish}
                    </button>
                  ) : null}
                </div>
              ) : null}
              <p className={styles.small}>{t.fresh}</p>
            </>
          )}
        </div>
      </div>
      <p role="status" className="sr-only">
        {said}
      </p>
    </div>
  );
}

/** The keys panel, which carries on by itself once there is a key more than when it opened. */
function KeyStep({ onReady }: { onReady: () => void }) {
  const had = useRef<number | null>(null);
  const ready = useRef(onReady);
  ready.current = onReady;
  const onChange = useCallback((providers: string[]) => {
    if (had.current !== null && providers.length > had.current) ready.current();
    had.current = providers.length;
  }, []);
  return <KeysPanel onChange={onChange} />;
}
