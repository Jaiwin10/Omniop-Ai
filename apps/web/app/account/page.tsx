import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { CodingTools } from '../../components/account/coding-tools';
import { DeleteAccount } from '../../components/account/delete-account';
import { PrivacyToggle } from '../../components/account/privacy-toggle';
import { SessionsList } from '../../components/account/sessions-list';
import { aiProviderTier } from '../../lib/ai-tier';
import { en } from '../../lib/i18n/en';
import { getViewer } from '../../lib/server-session';

export const metadata: Metadata = { title: en.account.title };

const card = 'mt-6 rounded-2xl border border-line bg-surface p-5 sm:p-6';
const heading = 'mb-4 font-medium text-lg tracking-[-0.02em]';

export default async function AccountPage() {
  const viewer = await getViewer();
  if (!viewer) redirect('/sign-in?next=/account');
  const t = en.account;
  return (
    <div className="mx-auto w-full max-w-2xl px-5 py-12 sm:py-16">
      <h1 className="font-medium text-3xl tracking-[-0.03em]">{t.title}</h1>
      <p className="mt-2 text-muted">
        {t.signedInAs} <span className="break-all text-fg">{viewer.user.email}</span>
      </p>

      <section aria-labelledby="account-privacy" className={card}>
        <h2 id="account-privacy" className={heading}>
          {t.privacy.title}
        </h2>
        <PrivacyToggle initial={viewer.privacy.usageLearning} />
        <h3 className="mt-6 mb-2 font-medium text-sm">{t.privacy.promisesTitle}</h3>
        <ul className="space-y-1 text-muted text-sm">
          {(aiProviderTier() === 'free' ? t.privacy.promisesFree : t.privacy.promises).map(
            (promise) => (
              <li key={promise}>{promise}</li>
            ),
          )}
        </ul>
      </section>

      <section aria-labelledby="account-sessions" className={card}>
        <h2 id="account-sessions" className={heading}>
          {t.sessions.title}
        </h2>
        <p className="mb-4 text-muted text-sm">{t.sessions.help}</p>
        <SessionsList />
      </section>

      <section aria-labelledby="account-coding-tools" className={card}>
        <h2 id="account-coding-tools" className={heading}>
          {t.codingTools.title}
        </h2>
        <p className="mb-4 text-muted text-sm">{t.codingTools.help}</p>
        <CodingTools />
      </section>

      <section aria-labelledby="account-data" className={card}>
        <h2 id="account-data" className={heading}>
          {t.data.title}
        </h2>
        <p className="mb-4 text-muted text-sm">{t.data.help}</p>
        <a
          href="/api/v1/me/export"
          download
          className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-5 font-medium text-fg hover:bg-raised"
        >
          {t.data.download}
        </a>
      </section>

      <section aria-labelledby="account-delete" className={card}>
        <h2 id="account-delete" className={heading}>
          {t.delete.title}
        </h2>
        <p className="mb-4 text-muted text-sm">{t.delete.help}</p>
        <DeleteAccount email={viewer.user.email} />
      </section>
    </div>
  );
}
