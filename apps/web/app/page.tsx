import type { CSSProperties } from 'react';
import { Composer } from '../components/welcome/composer';
import { HomeFacts, HomeStory } from '../components/welcome/home-story';
import { LivingMark } from '../components/welcome/living-mark';
import { Satin } from '../components/welcome/satin';
import { aiProviderTier } from '../lib/ai-tier';
import { en } from '../lib/i18n/en';

const delay = (seconds: number) => ({ '--d': `${seconds}s` }) as CSSProperties;

// Read per request: the trust strip depends on the AI plan set on the server (AI_PROVIDER_TIER).
export const dynamic = 'force-dynamic';

export default function WelcomePage() {
  const t = en.welcome;
  return (
    <div className="flex flex-col">
      <section
        data-welcome-hero
        className="relative isolate flex min-h-[calc(100svh-4.75rem)] flex-col"
      >
        <Satin className="satin pointer-events-none absolute inset-0 -z-10 size-full" />
        <div className="flex flex-1 flex-col items-center justify-center px-4 pt-6 pb-8 text-center sm:px-10 short:pt-2 short:pb-5">
          <LivingMark className="enter size-16 sm:size-20 short:size-14" />
          <h1 className="mt-7 font-medium short:mt-4 text-[length:var(--o-text-display)] leading-[1.02] tracking-[-0.045em]">
            <span className="enter-line">
              <span className="enter-mask" style={delay(0.3)}>
                {t.headlineLead}
              </span>
            </span>
            <span className="enter-line">
              <span className="enter-mask text-muted" style={delay(0.45)}>
                {t.headlineTail}
              </span>
            </span>
          </h1>
          <p
            className="enter mx-auto mt-3 max-w-[33rem] text-[length:var(--o-text-lede)] text-muted leading-relaxed"
            style={delay(0.6)}
          >
            {t.lede}
          </p>
          <div className="enter mt-8 flex w-full justify-center short:mt-6" style={delay(0.7)}>
            <Composer />
          </div>
        </div>
        <div className="enter-fade px-4 pb-6 sm:px-10" style={delay(0.9)}>
          <HomeFacts tier={aiProviderTier()} />
        </div>
      </section>
      <HomeStory />
    </div>
  );
}
