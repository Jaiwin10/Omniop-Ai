import type { CounterTry } from '@omniop/contracts';
import { type ReactNode, useState } from 'react';
import { en } from '../../../lib/i18n/en';
import styles from './counter.module.css';

const t = en.prooflab.counter;
/** Longer replies than this start folded, so three of them fit side by side. */
const LONG = 260;

/** A speech bubble over (or, on a phone, above) one character. */
export function Bubble({
  seat,
  name,
  children,
  tap,
  plain,
}: {
  seat: number;
  name: string;
  children: ReactNode;
  tap?: boolean;
  plain?: boolean;
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for form controls, this is speech
    <div
      role="group"
      aria-label={t.says(name)}
      className={styles.bubble}
      data-seat={seat}
      data-tap={tap || undefined}
      data-plain={plain || undefined}
    >
      <span className={styles.who} aria-hidden="true">
        {name}
      </span>
      {children}
    </div>
  );
}

/** One model's answers to the question on the counter: the newest, and the one before it. */
export function Answer({
  seat,
  name,
  tries,
  busy,
  onWrong,
  onRetry,
}: {
  seat: number;
  name: string;
  tries: CounterTry[];
  busy: boolean;
  onWrong: () => void;
  onRetry: () => void;
}) {
  const [open, setOpen] = useState(false);
  const last = tries.at(-1);
  if (!last || last.status === 'pending') {
    return (
      <Bubble seat={seat} name={name} plain>
        <span className={styles.thinking}>
          <i />
          <i />
          <i />
          <span className="sr-only">{t.thinking(name)}</span>
        </span>
      </Bubble>
    );
  }
  if (last.status === 'failed') {
    return (
      <Bubble seat={seat} name={name}>
        <p className={styles.said}>{t.failed[last.problem ?? ''] ?? t.failed.generic}</p>
        <p className={styles.verdict} data-bad="">
          {t.noShow}
        </p>
        <button
          type="button"
          className={styles.wrong}
          disabled={busy}
          aria-label={t.whose(t.retry, name)}
          onClick={onRetry}
        >
          {t.retry}
        </button>
      </Bubble>
    );
  }
  const output = last.output ?? '';
  const long = output.length > LONG || output.split('\n').length > 7;
  const before = tries.slice(0, -1).findLast((x) => x.status === 'done');
  const words = last.wrong ? t.change : before ? t.stillWrong : t.wrong;
  return (
    <Bubble seat={seat} name={name} tap={!busy}>
      {before ? <s className={styles.before}>{before.output}</s> : null}
      <p className={styles.said} data-clamped={(long && !open) || undefined}>
        {output}
      </p>
      {long ? (
        <button
          type="button"
          className={styles.more}
          aria-expanded={open}
          aria-label={t.whose(open ? t.readLess : t.readAll, name)}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? t.readLess : t.readAll}
        </button>
      ) : null}
      {last.wrong ? (
        <span className={styles.verdict} data-bad="">
          {t.marked}
        </span>
      ) : before ? (
        <span className={styles.verdict}>{t.nth(tries.length)}</span>
      ) : null}
      <button
        type="button"
        className={styles.wrong}
        disabled={busy}
        aria-label={t.whose(words, name)}
        onClick={onWrong}
      >
        {words}
      </button>
    </Bubble>
  );
}
