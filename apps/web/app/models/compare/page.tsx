import type { Metadata } from 'next';
import { ComparePage } from '../../../components/models/pages';
import { en } from '../../../lib/i18n/en';

export const metadata: Metadata = { title: en.models.compareTitle };

export default function ModelComparePage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-10 sm:py-14">
      <ComparePage />
    </div>
  );
}
