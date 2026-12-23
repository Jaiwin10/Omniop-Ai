import type { Metadata } from 'next';
import { Explorer } from '../../components/models/explorer';
import { en } from '../../lib/i18n/en';

export const metadata: Metadata = {
  title: en.models.metaTitle,
  description: en.models.lede,
};

export default function ModelsPage() {
  const t = en.models;
  return (
    <div className="mx-auto w-full max-w-7xl px-5 py-10 sm:py-14">
      <h1 className="font-medium text-3xl tracking-[-0.03em]">{t.title}</h1>
      <p className="mt-2 max-w-prose text-muted">{t.lede}</p>
      <p className="mt-1 text-muted text-sm">{t.dataNote}</p>
      <div className="mt-8">
        <Explorer />
      </div>
    </div>
  );
}
