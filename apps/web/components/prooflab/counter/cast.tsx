import type { CSSProperties, ReactNode } from 'react';
import styles from './counter.module.css';

export type Mouth = 'smile' | 'o' | 'flat' | 'sad' | 'big';
export type Act = 'think' | 'oops' | 'hop' | 'none';
export type Mood = { mouth: Mouth; act: Act /** 0 awake, 1 asleep. */; lid?: number };

const MOUTHS: Record<Mouth, string> = {
  smile: 'M-13 0 Q0 13 13 0',
  o: 'M-5 2 A6 7 0 1 0 6 2 A6 7 0 1 0 -5 2',
  flat: 'M-10 3 L10 3',
  sad: 'M-12 8 Q0 -5 12 8',
  big: 'M-17 -2 Q0 24 17 -2Z',
};
const BODY = 'var(--cream)';

type Look = { eye: [number, number, number]; mouth: string; hat: string; shape: ReactNode };
/** Three masks, by seat. The one eye with a mint light in it is Omniop's own mark. */
const LOOKS: Look[] = [
  {
    eye: [106, 92, 27],
    mouth: '104,140',
    hat: '103,40',
    shape: (
      <>
        <path
          d="M103 34 C98 14 82 12 74 20 C84 32 94 34 103 36 C108 18 122 12 132 18 C126 32 112 34 104 36Z"
          fill="var(--mint)"
        />
        <path d="M22 216 C10 104 46 34 104 34 C164 34 194 108 180 216Z" />
      </>
    ),
  },
  {
    eye: [104, 62, 24],
    mouth: '104,106',
    hat: '103,8',
    shape: (
      <>
        <path d="M54 216 L56 58 C56 -14 150 -14 150 58 L152 216Z" />
        <path
          d="M57 138 Q22 146 26 184 M149 138 Q184 146 180 184"
          fill="none"
          stroke={BODY}
          strokeWidth="15"
          strokeLinecap="round"
        />
      </>
    ),
  },
  {
    eye: [100, 112, 29],
    mouth: '100,158',
    hat: '100,62',
    shape: (
      <path d="M2 216 C-8 176 4 152 22 142 C8 112 34 84 60 94 C66 58 122 48 138 84 C166 74 192 100 180 136 C202 150 208 184 198 216Z" />
    ),
  },
];

/** One character behind the counter. Decoration: what it says and how it did are text beside it. */
export function Character({
  seat,
  name,
  mood,
  won,
  lost,
}: {
  seat: number;
  name: string;
  mood: Mood;
  won: boolean;
  lost: boolean;
}) {
  const look = LOOKS[seat] ?? (LOOKS[0] as Look);
  const [x, y, r] = look.eye;
  const filled = mood.mouth === 'big' || mood.mouth === 'o';
  return (
    <div
      className={`${styles.figure} ${lost ? styles.lost : ''}`}
      data-figure={seat}
      data-act={mood.act}
      data-won={won || undefined}
    >
      <svg viewBox="0 0 206 216" aria-hidden="true">
        <clipPath id={`counter-eye-${seat}`}>
          <circle cx={x} cy={y} r={r} />
        </clipPath>
        <g className={styles.body} fill={BODY}>
          {look.shape}
          <circle data-eye="" cx={x} cy={y} r={r} fill="var(--ink)" />
          <g clipPath={`url(#counter-eye-${seat})`}>
            <g data-pupil="" className={styles.pupil}>
              <circle cx={x} cy={y} r={r * 0.44} fill="var(--mint)" />
              <circle cx={x + r * 0.14} cy={y - r * 0.16} r={r * 0.12} fill="#fff" />
            </g>
            <rect
              className={styles.lid}
              x={x - r}
              y={y - r}
              width={2 * r}
              height={2 * r}
              style={{ '--lid': `${((mood.lid ?? 0) - 1) * 2 * r}px` } as CSSProperties}
            />
          </g>
          <path
            transform={`translate(${look.mouth})`}
            d={MOUTHS[mood.mouth]}
            fill={filled ? 'var(--ink)' : 'none'}
            stroke="var(--ink)"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <g transform={`translate(${look.hat})`}>
            <g className={styles.crown}>
              <path
                d="M-32 6 L-40 -34 L-17 -16 L0 -46 L17 -16 L40 -34 L32 6Z"
                fill="var(--mint)"
                stroke="var(--mint)"
                strokeWidth="6"
                strokeLinejoin="round"
              />
              <path d="M-32 -3 Q0 5 32 -3" stroke="var(--ink)" strokeWidth="3" fill="none" />
            </g>
          </g>
        </g>
      </svg>
      <span className={styles.name}>{name}</span>
    </div>
  );
}
