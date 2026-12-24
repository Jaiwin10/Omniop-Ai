import type { Metadata } from 'next';
import { WaitlistForm } from '../../components/waitlist/waitlist-form';
import { en } from '../../lib/i18n/en';

export const metadata: Metadata = { title: en.waitlist.title };

type SearchParams = Promise<{ email?: string }>;

export default async function WaitlistPage({ searchParams }: { searchParams: SearchParams }) {
  const { email } = await searchParams;
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-12">
      <section aria-labelledby="waitlist-title" className="w-full max-w-sm">
        <h1 id="waitlist-title" className="page-title">
          {en.waitlist.title}
        </h1>
        <p className="page-lede mb-8">{en.waitlist.lede}</p>
        <WaitlistForm initialEmail={email ?? ''} />
      </section>
    </div>
  );
}
