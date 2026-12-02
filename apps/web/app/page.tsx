import type { CSSProperties } from 'react';
import { FocusMark } from '../components/brand/focus-mark';
import { en } from '../lib/i18n/en';

const delay = (seconds: number) => ({ '--d': `${seconds}s` }) as CSSProperties;

export default function WelcomePage() {
  return (
    <section className="mx-auto flex max-w-3xl flex-col items-center px-5 pt-20 text-center">
      <FocusMark animated className="welcome-mark size-16 text-fg" />
      <h1 className="mt-8 font-medium text-[length:var(--o-text-display)] leading-[1.02] tracking-[-0.045em]">
        <span className="enter-line">
          <span className="enter-mask" style={delay(0.42)}>
            {en.welcome.headlineLead}
          </span>
        </span>
        <span className="enter-line">
          <span className="enter-mask text-muted" style={delay(0.58)}>
            {en.welcome.headlineTail}
          </span>
        </span>
      </h1>
      <p
        className="enter mx-auto mt-4 max-w-[34rem] text-[length:var(--o-text-lede)] text-muted"
        style={delay(0.75)}
      >
        {en.welcome.lede}
      </p>
    </section>
  );
}
