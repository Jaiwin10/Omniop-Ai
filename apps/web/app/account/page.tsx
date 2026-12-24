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

export default async function AccountPage() {
  const viewer = await getViewer();
  if (!viewer) redirect('/sign-in?next=/account');
  const t = en.account;
  return (
    <div className="page">
      <h1 className="page-title">{t.title}</h1>
      <p className="page-lede mb-10">
        {t.signedInAs} <span className="break-all text-fg">{viewer.user.email}</span>
      </p>

      <section aria-labelledby="account-privacy" className="part">
        <h2 id="account-privacy" className="part-title">
          {t.privacy.title}
        </h2>
        <div className="mt-5">
          <PrivacyToggle initial={viewer.privacy.usageLearning} />
        </div>
        <h3 className="mt-6 mb-2 font-medium text-sm">{t.privacy.promisesTitle}</h3>
        <ul className="space-y-1 text-muted text-sm">
          {(aiProviderTier() === 'free' ? t.privacy.promisesFree : t.privacy.promises).map(
            (promise) => (
              <li key={promise}>{promise}</li>
            ),
          )}
        </ul>
      </section>

      <section aria-labelledby="account-sessions" className="part">
        <h2 id="account-sessions" className="part-title">
          {t.sessions.title}
        </h2>
        <p className="part-lede mb-5">{t.sessions.help}</p>
        <SessionsList />
      </section>

      <section aria-labelledby="account-coding-tools" className="part">
        <h2 id="account-coding-tools" className="part-title">
          {t.codingTools.title}
        </h2>
        <p className="part-lede mb-5">{t.codingTools.help}</p>
        <CodingTools />
      </section>

      <section aria-labelledby="account-data" className="part">
        <h2 id="account-data" className="part-title">
          {t.data.title}
        </h2>
        <p className="part-lede mb-5">{t.data.help}</p>
        <a href="/api/v1/me/export" download className="btn btn-plain">
          {t.data.download}
        </a>
      </section>

      <section aria-labelledby="account-delete" className="part">
        <h2 id="account-delete" className="part-title">
          {t.delete.title}
        </h2>
        <p className="part-lede mb-5">{t.delete.help}</p>
        <DeleteAccount email={viewer.user.email} />
      </section>
    </div>
  );
}
