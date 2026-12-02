import type { Metadata } from 'next';
import { WaitlistForm } from '../../components/waitlist/waitlist-form';
import { en } from '../../lib/i18n/en';

export const metadata: Metadata = { title: en.waitlist.title };

type SearchParams = Promise<{ email?: string }>;

export default async function WaitlistPage({ searchParams }: { searchParams: SearchParams }) {
  const { email } = await searchParams;
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-12">
      <section aria-labelledby="waitlist-title" className="w-full max-w-md">
        <h1 id="waitlist-title" className="font-medium text-3xl tracking-[-0.03em]">
          {en.waitlist.title}
        </h1>
        <p className="mt-2 mb-8 text-muted">{en.waitlist.lede}</p>
        <WaitlistForm initialEmail={email ?? ''} />
      </section>
    </div>
  );
}
