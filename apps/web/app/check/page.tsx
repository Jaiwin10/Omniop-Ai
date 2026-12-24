import type { Metadata } from 'next';
import { CodeCheck } from '../../components/check/code-check';
import { en } from '../../lib/i18n/en';

export const metadata: Metadata = { title: en.check.metaTitle, description: en.check.lede };

/** The code check without a project, open to everyone. */
export default function CheckPage() {
  const t = en.check;
  return (
    <div className="page">
      <h1 className="page-title">{t.pageTitle}</h1>
      <p className="page-lede">{t.lede}</p>
      <h2 className="sr-only">{t.title}</h2>
      <div className="mt-8">
        <CodeCheck />
      </div>
      <p className="mt-10 max-w-[52ch] text-muted text-sm">
        {t.noPlan}{' '}
        <a href="/" className="link text-fg">
          {t.makePlan}
        </a>
      </p>
    </div>
  );
}
