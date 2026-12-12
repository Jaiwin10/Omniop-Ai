'use client';

import { useEffect, useRef } from 'react';
import type { AiProviderTier } from '../../lib/ai-tier';
import { en } from '../../lib/i18n/en';
import { focusWelcomePrompt } from './living-mark';

/** The trust strip on the first screen. On the free AI plan it never claims "never used for training". */
export function HomeFacts({ tier }: { tier: AiProviderTier }) {
  const facts = tier === 'free' ? en.welcome.factsFree : en.welcome.facts;
  return (
    <ul className="mx-auto flex max-w-3xl flex-col items-center gap-2 text-muted text-sm sm:flex-row sm:justify-center sm:gap-8">
      {facts.map((fact) => (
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
  );
}

/**
 * Below the first screen: a statement that lights up word by word as you scroll, the five steps
 * rising in with a mint line drawing across them, and a way back to the prompt. Motion only when
 * allowed; the rest state (everything visible and lit) is the default without JavaScript.
 */
export function HomeStory() {
  const t = en.welcome.story;
  const root = useRef<HTMLDivElement>(null);
  const words = t.statement.split(' ');

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (reduce) return;
    el.dataset.motion = 'on';
    const wordEls = [...el.querySelectorAll<HTMLElement>('.story-words i')];
    const statement = el.querySelector<HTMLElement>('.story-words');
    const steps = el.querySelector<HTMLElement>('.story-steps');

    let ticking = false;
    const update = () => {
      ticking = false;
      const vh = window.innerHeight;
      if (statement) {
        const r = statement.getBoundingClientRect();
        const progress =
          Math.min(1, Math.max(0, (vh * 0.85 - r.top) / (r.height + vh * 0.3))) * 1.1;
        const lit = Math.round(progress * wordEls.length);
        wordEls.forEach((w, i) => {
          w.toggleAttribute('data-lit', i < lit);
        });
      }
      if (steps) {
        const r = steps.getBoundingClientRect();
        const p = Math.min(1, Math.max(0, (vh * 0.9 - r.top) / (vh * 0.55)));
        steps.style.setProperty('--line', p.toFixed(3));
      }
    };
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);

    const observer =
      typeof IntersectionObserver === 'function'
        ? new IntersectionObserver(
            (entries) => {
              for (const entry of entries) {
                if (entry.isIntersecting) {
                  entry.target.setAttribute('data-in', '');
                  observer?.unobserve(entry.target);
                }
              }
            },
            { threshold: 0.15, rootMargin: '0px 0px -6% 0px' },
          )
        : null;
    for (const r of el.querySelectorAll('.reveal')) observer?.observe(r);

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      observer?.disconnect();
      delete el.dataset.motion;
    };
  }, []);

  return (
    <div ref={root} className="home-story">
      <section aria-label={t.statementLabel} className="px-5 py-20 sm:px-10 sm:py-28">
        <div className="reveal mx-auto max-w-4xl rounded-3xl border border-line bg-surface/70 p-8 backdrop-blur-xl sm:p-14">
          <p className="mb-5 font-mono text-[length:var(--o-text-label)] text-accent-fg uppercase tracking-[var(--o-tracking-label)]">
            {t.eyebrow}
          </p>
          <p className="story-words font-medium text-[clamp(1.6rem,3.6vw,2.9rem)] leading-[1.15] tracking-[-0.03em]">
            {words.map((word, i) =>
              word.startsWith('*') ? (
                // biome-ignore lint/suspicious/noArrayIndexKey: words repeat; their order is fixed
                <i key={i} className="k">
                  {word.slice(1)}{' '}
                </i>
              ) : (
                // biome-ignore lint/suspicious/noArrayIndexKey: words repeat; their order is fixed
                <i key={i}>{word} </i>
              ),
            )}
          </p>
        </div>
      </section>

      <section aria-labelledby="story-steps-title" className="px-5 pb-20 sm:px-10 sm:pb-28">
        <div className="mx-auto max-w-6xl">
          <h2
            id="story-steps-title"
            className="reveal font-medium text-[clamp(1.9rem,3.6vw,3rem)] leading-[1.05] tracking-[-0.035em]"
          >
            {t.stepsTitle}
          </h2>
          <p
            className="reveal mt-3 mb-10 max-w-2xl text-muted text-lg"
            style={{ '--d': '120ms' } as React.CSSProperties}
          >
            {t.stepsLede}
          </p>
          <ol className="story-steps grid gap-3 pt-7 md:grid-cols-5">
            {t.steps.map((step, i) => (
              <li
                key={step.title}
                className="reveal rounded-2xl border border-line bg-surface/70 p-5 backdrop-blur-xl"
                style={{ '--d': `${i * 110}ms` } as React.CSSProperties}
              >
                <span className="font-mono text-faint text-xs">0{i + 1}</span>
                <svg viewBox="0 0 64 64" aria-hidden="true" className="mt-3 size-7">
                  <circle
                    cx="32"
                    cy="32"
                    r={10 + i * 3.5}
                    fill="none"
                    stroke={i === 2 ? 'var(--o-accent)' : 'currentColor'}
                    strokeWidth="5"
                  />
                </svg>
                <h3 className="mt-3 font-medium text-lg">{step.title}</h3>
                <p className="mt-1 text-muted text-sm leading-relaxed">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-label={t.ctaLabel} className="px-5 pb-24 text-center sm:px-10">
        <div className="reveal mx-auto max-w-2xl">
          <p className="font-medium text-[clamp(1.6rem,3vw,2.4rem)] tracking-[-0.03em]">
            {t.ctaTitle}
          </p>
          <button
            type="button"
            onClick={() => {
              window.scrollTo?.({ top: 0, behavior: 'smooth' });
              focusWelcomePrompt();
            }}
            className="mt-6 inline-flex min-h-11 items-center rounded-full bg-accent px-6 font-medium text-on-accent"
          >
            {t.cta}
          </button>
        </div>
      </section>
    </div>
  );
}
