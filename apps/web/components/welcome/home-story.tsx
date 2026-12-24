'use client';

import { type ReactNode, useEffect, useRef } from 'react';
import type { AiProviderTier } from '../../lib/ai-tier';
import { en } from '../../lib/i18n/en';
import { focusWelcomePrompt } from './living-mark';

/** Takes you down to the prompt at the end of the page and focuses it. */
export function StartButton() {
  return (
    <button type="button" onClick={focusWelcomePrompt} className="btn btn-primary">
      {en.welcome.start}
    </button>
  );
}

/** What Omniop promises. On the free AI plan it never claims "never used for training". */
export function HomeFacts({ tier }: { tier: AiProviderTier }) {
  const facts = tier === 'free' ? en.welcome.factsFree : en.welcome.facts;
  return (
    <ul className="flex flex-wrap gap-x-8 gap-y-1 text-muted text-sm">
      {facts.map((fact) => (
        <li key={fact}>{fact}</li>
      ))}
    </ul>
  );
}

/**
 * Below the first screen: a statement and the five steps, both lighting up as you read down the
 * page. One idea of motion, and only when allowed; the rest state (everything lit) is the default
 * without JavaScript.
 */
export function HomeStory({ children }: { children?: ReactNode }) {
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
    const steps = [...el.querySelectorAll<HTMLElement>('.story-steps > li')];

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
      for (const step of steps)
        step.toggleAttribute('data-lit', step.getBoundingClientRect().top < vh * 0.72);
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
                  wipeOf.get(entry.target)?.setAttribute('data-in', '');
                  observer?.unobserve(entry.target);
                }
              }
            },
            { threshold: 0.15, rootMargin: '0px 0px -6% 0px' },
          )
        : null;
    // A wiping heading is clipped to nothing until it wipes in, so it never "intersects": watch
    // its section instead.
    const wipeOf = new Map<Element, Element>();
    for (const w of el.querySelectorAll('.wipe')) {
      const parent = w.parentElement;
      if (parent) wipeOf.set(parent, w);
    }
    for (const section of wipeOf.keys()) observer?.observe(section);

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      observer?.disconnect();
      delete el.dataset.motion;
    };
  }, []);

  return (
    <div ref={root} className="home-story">
      <section
        id="why"
        aria-label={t.statementLabel}
        className="mx-auto max-w-6xl scroll-mt-24 px-5 pt-28 pb-24 sm:px-10 sm:pt-40 sm:pb-36"
      >
        <p className="story-words max-w-[24ch] font-medium text-[clamp(1.9rem,4.6vw,3.75rem)] leading-[1.12] tracking-[-0.035em]">
          {words.map((word, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: words repeat; their order is fixed
            <i key={i}>{word} </i>
          ))}
        </p>
      </section>

      <section
        id="how"
        aria-labelledby="story-steps-title"
        className="mx-auto grid max-w-6xl scroll-mt-24 gap-x-16 gap-y-10 px-5 pb-24 sm:px-10 sm:pb-36 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
      >
        <div>
          <h2
            id="story-steps-title"
            className="wipe font-medium text-[clamp(1.9rem,3.6vw,3rem)] leading-[1.05] tracking-[-0.035em]"
          >
            {t.stepsTitle}
          </h2>
          <p className="mt-5 max-w-[34ch] text-lg text-muted leading-relaxed">{t.stepsLede}</p>
        </div>
        <ol className="story-steps">
          {t.steps.map((step) => (
            <li
              key={step.title}
              className="grid gap-x-8 gap-y-1 border-line border-t py-6 first:border-t-0 first:pt-0 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-baseline"
            >
              <h3 className="font-medium text-2xl leading-tight tracking-[-0.02em]">
                {step.title}
              </h3>
              <p className="max-w-[48ch] text-muted leading-relaxed">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>
      {children}
    </div>
  );
}
