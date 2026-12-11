import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AiDataNotice } from '../../components/ai-data-notice';
import { ProjectsHome } from '../../components/projects/project-view';
import { en } from '../../lib/i18n/en';
import { getViewer } from '../../lib/server-session';

export const metadata: Metadata = { title: en.projects.title };

export default async function ProjectsPage() {
  if (!(await getViewer())) redirect('/sign-in?next=/projects');
  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-10 sm:py-14">
      <h1 className="font-medium text-3xl tracking-[-0.03em]">{en.projects.title}</h1>
      <p className="mt-2 mb-8 max-w-prose text-muted">{en.projects.lede}</p>
      <AiDataNotice />
      <ProjectsHome />
    </div>
  );
}
