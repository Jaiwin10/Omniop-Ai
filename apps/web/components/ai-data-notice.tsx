import { type AiProviderTier, aiProviderTier } from '../lib/ai-tier';
import { en } from '../lib/i18n/en';

/** A short, honest notice where people type to the AI, shown only on the free AI plan. */
export function AiDataNoticeView({ tier }: { tier: AiProviderTier }) {
  if (tier === 'paid') return null;
  return (
    <p role="note" className="mx-auto w-full max-w-3xl px-5 pt-4 text-muted text-xs">
      {en.aiNotice.free}{' '}
      <a href="/privacy" className="underline underline-offset-4 hover:text-fg">
        {en.aiNotice.more}
      </a>
    </p>
  );
}

/** Server component: reads the AI plan from the environment at request time. */
export function AiDataNotice() {
  return <AiDataNoticeView tier={aiProviderTier()} />;
}
