import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ComparePage } from '../../../components/models/pages';
import { en } from '../../../lib/i18n/en';
import { getViewer } from '../../../lib/server-session';

export const metadata: Metadata = { title: en.models.compareTitle };

export default async function ModelComparePage() {
  if (!(await getViewer())) redirect('/sign-in?next=/models');
  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-10 sm:py-14">
      <ComparePage />
    </div>
  );
}
