import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AiDataNotice } from '../../../components/ai-data-notice';
import { ProjectPage } from '../../../components/projects/project-view';
import { en } from '../../../lib/i18n/en';
import { getViewer } from '../../../lib/server-session';

export const metadata: Metadata = { title: en.projects.title };

export default async function ProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await getViewer())) redirect(`/sign-in?next=${encodeURIComponent(`/projects/${id}`)}`);
  return (
    <div className="page lg:max-w-[70rem]">
      <AiDataNotice />
      <ProjectPage id={id} />
    </div>
  );
}
