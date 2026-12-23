import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SignInForm } from '../../components/auth/sign-in-form';
import { en } from '../../lib/i18n/en';
import { safeNext } from '../../lib/safe-next';
import { getViewerIfKnown } from '../../lib/server-session';

export const metadata: Metadata = { title: en.auth.title };

type SearchParams = Promise<{ next?: string; email?: string; error?: string; reauth?: string }>;

export default async function SignInPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const next = safeNext(params.next);
  // reauth: a signed-in person proving it's them again (e.g. before deleting their account).
  if (!params.reauth && (await getViewerIfKnown())) redirect(next);
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-12">
      <section aria-labelledby="sign-in-title" className="w-full max-w-sm">
        <h1 id="sign-in-title" className="font-medium text-3xl tracking-[-0.03em]">
          {en.auth.title}
        </h1>
        <p className="mt-2 mb-8 text-muted">{en.auth.lede}</p>
        <SignInForm
          next={next}
          initialEmail={params.email ?? ''}
          initialError={params.error ?? null}
        />
      </section>
    </div>
  );
}
