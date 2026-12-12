import type { CSSProperties } from 'react';
import { LensLockup } from '../components/brand/lens-mark';
import { Composer } from '../components/welcome/composer';
import { HoldToEnter } from '../components/welcome/hold-to-enter';
import { HomeNav } from '../components/welcome/home-nav';
import { HomeStage } from '../components/welcome/home-stage';
import { HomeFacts, HomeStory, StartButton } from '../components/welcome/home-story';
import { LivingMark } from '../components/welcome/living-mark';
import { Satin } from '../components/welcome/satin';
import { aiProviderTier } from '../lib/ai-tier';
import { en } from '../lib/i18n/en';

const delay = (seconds: number) => ({ '--d': `${seconds}s` }) as CSSProperties;

// Read per request: the trust strip depends on the AI plan set on the server (AI_PROVIDER_TIER).
export const dynamic = 'force-dynamic';

/**
 * The home page as an experience (ADR-058, ADR-059): satin flowing behind the whole page, a first
 * screen with the living mark and the name, a story that unfolds as you scroll under a frosted
 * bar, and the prompt at the end in a frosted panel.
 */
export default function WelcomePage() {
  const t = en.welcome;
  return (
    <div className="flex flex-col">
      <Satin data-satin-page className="pointer-events-none fixed inset-0 -z-10" />
      <HomeNav />

      <section
        id="top"
        data-welcome-hero
        className="relative flex min-h-[calc(100svh-4.75rem)] flex-col"
      >
        <HoldToEnter target="why" />
        <HomeStage className="flex flex-1 flex-col items-center justify-center px-4 pt-4 pb-6 text-center">
          <LivingMark className="enter size-[clamp(8.5rem,19vw,14rem)] short:size-[clamp(7rem,15vh,10rem)]" />
          <h1 className="mt-6 font-light text-[clamp(3.4rem,8vw,7rem)] leading-none tracking-[-0.055em] short:mt-4">
            <span className="enter-line">
              <span className="enter-mask" style={delay(0.3)}>
                {t.name}
              </span>
            </span>
          </h1>
          <p className="enter mt-3 text-[length:var(--o-text-lede)] text-muted" style={delay(0.5)}>
            {t.tagline}
          </p>
        </HomeStage>
        <div
          className="enter-fade flex flex-col items-center gap-3 px-4 pb-6 text-sm text-muted"
          style={delay(0.9)}
        >
          <StartButton />
          <p className="motion-only">{t.hint}</p>
          <p className="still-only">{t.hintStill}</p>
          <span aria-hidden="true" className="scroll-cue" />
        </div>
      </section>

      <HomeStory>
        <section
          id="ask"
          aria-labelledby="ask-title"
          className="scroll-mt-24 px-4 pb-20 sm:px-10 sm:pb-28"
        >
          <div className="rise mx-auto max-w-4xl rounded-3xl border border-line bg-surface/70 px-4 py-10 text-center backdrop-blur-xl sm:px-10 sm:py-14">
            <h2
              id="ask-title"
              className="font-medium text-[clamp(1.9rem,3.6vw,3rem)] leading-[1.05] tracking-[-0.035em]"
            >
              {t.askTitle}
            </h2>
            <p className="mx-auto mt-3 max-w-[33rem] text-muted">{t.lede}</p>
            <div className="mt-8 flex w-full justify-center">
              <Composer />
            </div>
            <div className="mt-8">
              <HomeFacts tier={aiProviderTier()} />
            </div>
          </div>
        </section>

        <section aria-labelledby="mark-title" className="px-5 pb-24 sm:px-10">
          <div className="mx-auto max-w-6xl">
            <h2
              id="mark-title"
              className="wipe font-medium text-[clamp(1.9rem,3.6vw,3rem)] leading-[1.05] tracking-[-0.035em]"
            >
              {t.mark.title}
            </h2>
            <p className="reveal mt-3 mb-10 max-w-2xl text-muted text-lg">{t.mark.text}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div
                className="reveal flex items-center rounded-3xl border border-line bg-surface/70 p-8 text-[2rem] text-fg backdrop-blur-xl"
                style={delay(0.15)}
              >
                <LensLockup />
              </div>
              <div
                className="reveal flex items-center rounded-3xl bg-[#eef4f1] p-8 text-[2rem] text-[#0a0a0b]"
                style={delay(0.26)}
              >
                <LensLockup />
              </div>
            </div>
          </div>
        </section>
      </HomeStory>
    </div>
  );
}
