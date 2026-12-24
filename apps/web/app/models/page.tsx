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
    <div className="page-wide">
      <h1 className="page-title">{t.title}</h1>
      <p className="page-lede">{t.lede}</p>
      <p className="mt-1.5 max-w-[65ch] text-muted text-sm">{t.dataNote}</p>
      <div className="mt-10">
        <Explorer />
      </div>
    </div>
  );
}
