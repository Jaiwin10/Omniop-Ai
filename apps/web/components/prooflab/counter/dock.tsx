import { COUNTER } from '@omniop/contracts';
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { en } from '../../../lib/i18n/en';
import styles from './counter.module.css';

const t = en.prooflab.counter;

function Bell() {
  return (
    <svg viewBox="0 0 40 30" aria-hidden="true">
      <path d="M5 23a15 15 0 0 1 30 0Z" fill="var(--mint)" />
      <rect x="2" y="24" width="36" height="4" rx="2" fill="var(--cream)" />
      <rect x="18" y="3" width="4" height="6" rx="2" fill="var(--cream)" />
    </svg>
  );
}

/** The customer's words on a slip of paper, sent with the bell. */
export function Slip({
  value,
  onChange,
  onSend,
  asked,
  sent,
  focus,
}: {
  value: string;
  onChange: (text: string) => void;
  onSend: (text: string) => void;
  asked: boolean;
  sent: boolean;
  /** Take the focus, once the person is already playing. */
  focus: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // Not on a touch screen: it would open the keyboard over what they just said.
    if (focus && matchMedia?.('(hover: hover)').matches) {
      input.current?.focus({ preventScroll: true });
    }
  }, [focus]);
  function submit(event: FormEvent) {
    event.preventDefault();
    if (value.trim()) onSend(value.trim());
    else input.current?.focus();
  }
  return (
    <form className={styles.slip} data-sent={sent || undefined} onSubmit={submit}>
      <input
        ref={input}
        aria-label={t.slip}
        placeholder={asked ? t.next : t.first}
        autoComplete="off"
        maxLength={COUNTER.textMax}
        value={value}
        disabled={sent}
        onChange={(e) => onChange(e.target.value)}
      />
      <button type="submit" className={styles.bell} disabled={sent}>
        <Bell />
        {t.ring}
      </button>
    </form>
  );
}

/** "What did Juno get wrong?" and, for a fact, the note everyone reads. */
export function Correct({
  name,
  others,
  marked,
  onTeach,
  onFine,
  onBack,
}: {
  name: string;
  /** The others with an answer to this question, who may have got it wrong too. */
  others: { seat: number; name: string }[];
  marked: boolean;
  /** A note to teach, and who else got it wrong; without a note, only the mark. */
  onTeach: (note: string | null, others: number[]) => void;
  onFine: () => void;
  onBack: () => void;
}) {
  const [writing, setWriting] = useState(false);
  const [note, setNote] = useState('');
  const [also, setAlso] = useState<number[]>([]);
  const title = useRef<HTMLParagraphElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (writing) input.current?.focus({ preventScroll: true });
    else title.current?.focus({ preventScroll: true });
  }, [writing]);

  if (!writing) {
    return (
      <>
        <p ref={title} tabIndex={-1} className={styles.ask}>
          {t.why(name)}
        </p>
        <div className={styles.row} data-tight="">
          <button type="button" className={styles.pick} onClick={() => setWriting(true)}>
            {t.reasons.fact}
          </button>
          <button type="button" className={styles.pick} onClick={() => onTeach(t.rules.long, [])}>
            {t.reasons.long}
          </button>
          <button type="button" className={styles.pick} onClick={() => onTeach(t.rules.cold, [])}>
            {t.reasons.cold}
          </button>
          {marked ? null : (
            <button type="button" className={styles.pick} onClick={() => onTeach(null, [])}>
              {t.reasons.only}
            </button>
          )}
        </div>
        <button type="button" className={styles.quiet} onClick={marked ? onFine : onBack}>
          {t.fine}
        </button>
      </>
    );
  }
  return (
    <>
      <p className={styles.ask}>{t.noteTitle}</p>
      <form
        className={styles.slip}
        data-note=""
        onSubmit={(event) => {
          event.preventDefault();
          if (note.trim()) onTeach(note.trim(), also);
          else input.current?.focus();
        }}
      >
        <input
          ref={input}
          aria-label={t.noteField}
          placeholder={t.noteHint}
          autoComplete="off"
          maxLength={COUNTER.noteMax}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <button type="submit" className={styles.bell}>
          {t.pin}
        </button>
      </form>
      <div className={styles.row} data-tight="">
        {others.length > 0 ? <span>{t.alsoWrong}</span> : null}
        {others.map((o) => (
          <button
            key={o.seat}
            type="button"
            className={styles.pick}
            aria-pressed={also.includes(o.seat)}
            onClick={() =>
              setAlso((now) =>
                now.includes(o.seat) ? now.filter((s) => s !== o.seat) : [...now, o.seat],
              )
            }
          >
            {o.name}
          </button>
        ))}
        <button type="button" className={styles.quiet} onClick={onBack}>
          {t.back}
        </button>
      </div>
    </>
  );
}

/** A thing said on the stage's dark counter. */
export function Notice({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className={styles.problem}>
      {children}
    </div>
  );
}
