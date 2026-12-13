import { type AiProviderTier, aiProviderTier } from '../lib/ai-tier';
import { en } from '../lib/i18n/en';

/** A short, honest notice where people type to the AI, shown only on the free AI plan. */
export function AiDataNoticeView({
  tier,
  className = 'mx-auto w-full max-w-3xl px-5 pt-4 text-muted',
}: {
  tier: AiProviderTier;
  className?: string;
}) {
  if (tier === 'paid') return null;
  return (
    <p role="note" className={`${className} text-xs`}>
      {en.aiNotice.free}{' '}
      <a href="/privacy" className="underline underline-offset-4 hover:text-fg">
        {en.aiNotice.more}
      </a>
    </p>
  );
}

/** Server component: reads the AI plan from the environment at request time. */
export function AiDataNotice({ className }: { className?: string }) {
  return <AiDataNoticeView tier={aiProviderTier()} className={className} />;
}
