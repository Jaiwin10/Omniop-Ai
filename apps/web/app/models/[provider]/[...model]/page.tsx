import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { parseModelPath } from '../../../../components/models/format';
import { ModelPage } from '../../../../components/models/pages';
import { en } from '../../../../lib/i18n/en';
import { getViewer } from '../../../../lib/server-session';

export const metadata: Metadata = { title: en.models.title };

export default async function ModelDetailPage({
  params,
}: {
  params: Promise<{ provider: string; model: string[] }>;
}) {
  const { provider, model } = await params;
  const path = parseModelPath([provider, ...model]);
  if (!(await getViewer()))
    redirect(`/sign-in?next=${encodeURIComponent(`/models/${provider}/${model.join('/')}`)}`);
  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-10 sm:py-14">
      <ModelPage provider={path.provider} model={path.model} />
    </div>
  );
}
