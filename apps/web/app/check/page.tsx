import type { Metadata } from 'next';
import { CodeCheck } from '../../components/check/code-check';
import { en } from '../../lib/i18n/en';

export const metadata: Metadata = { title: en.check.metaTitle, description: en.check.lede };

/** The code check without a project, open to everyone. */
export default function CheckPage() {
  const t = en.check;
  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-10 sm:py-14">
      <h1 className="font-medium text-3xl tracking-[-0.03em]">{t.pageTitle}</h1>
      <p className="mt-2 max-w-prose text-muted">{t.lede}</p>
      <h2 className="sr-only">{t.title}</h2>
      <div className="mt-8">
        <CodeCheck />
      </div>
      <p className="mt-10 max-w-prose text-muted text-sm">
        {t.noPlan}{' '}
        <a href="/" className="text-fg underline underline-offset-4">
          {t.makePlan}
        </a>
      </p>
    </div>
  );
}
