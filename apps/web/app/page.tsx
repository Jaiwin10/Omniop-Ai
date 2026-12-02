import type { CSSProperties } from 'react';
import { FocusMark } from '../components/brand/focus-mark';
import { Composer } from '../components/welcome/composer';
import { en } from '../lib/i18n/en';

const delay = (seconds: number) => ({ '--d': `${seconds}s` }) as CSSProperties;

export default function WelcomePage() {
  const t = en.welcome;
  return (
    <div className="flex flex-1 flex-col">
      <section className="flex flex-1 flex-col items-center justify-center px-4 pt-6 pb-8 text-center sm:px-10 short:pt-2 short:pb-5">
        <FocusMark animated className="welcome-mark size-14 text-fg sm:size-16 short:size-12" />
        <h1 className="mt-8 font-medium short:mt-5 text-[length:var(--o-text-display)] leading-[1.02] tracking-[-0.045em]">
          <span className="enter-line">
            <span className="enter-mask" style={delay(0.42)}>
              {t.headlineLead}
            </span>
          </span>
          <span className="enter-line">
            <span className="enter-mask text-muted" style={delay(0.62)}>
              {t.headlineTail}
            </span>
          </span>
        </h1>
        <p
          className="enter mx-auto mt-3 max-w-[33rem] text-[length:var(--o-text-lede)] text-muted leading-relaxed"
          style={delay(0.82)}
        >
          {t.lede}
        </p>
        <div className="enter mt-8 flex w-full justify-center short:mt-6" style={delay(0.96)}>
          <Composer />
        </div>
      </section>
      <footer className="enter-fade px-4 pb-6 sm:px-10" style={delay(1.2)}>
        <ul className="mx-auto flex max-w-3xl flex-col items-center gap-2 text-muted text-sm sm:flex-row sm:justify-center sm:gap-8">
          {t.facts.map((fact) => (
            <li key={fact} className="flex items-center gap-2">
              <svg
                aria-hidden="true"
                width="14"
                height="14"
                viewBox="0 0 16 16"
                fill="none"
                stroke="var(--o-accent)"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m3.5 8.5 3 3 6-7" />
              </svg>
              {fact}
            </li>
          ))}
        </ul>
      </footer>
    </div>
  );
}
