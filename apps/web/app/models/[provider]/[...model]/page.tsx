import type { Metadata } from 'next';
import { parseModelPath } from '../../../../components/models/format';
import { ModelPage } from '../../../../components/models/pages';
import { en } from '../../../../lib/i18n/en';

type Props = { params: Promise<{ provider: string; model: string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { provider, model } = await params;
  const path = parseModelPath([provider, ...model]);
  return {
    title: en.models.detailTitle(path.model, path.provider),
    description: en.models.detailDescription(path.model, path.provider),
  };
}

export default async function ModelDetailPage({ params }: Props) {
  const { provider, model } = await params;
  const path = parseModelPath([provider, ...model]);
  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-10 sm:py-14">
      <ModelPage provider={path.provider} model={path.model} />
    </div>
  );
}
