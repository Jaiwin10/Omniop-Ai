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
    <div className="page">
      <h1 className="page-title">{en.projects.title}</h1>
      <p className="page-lede mb-8">{en.projects.lede}</p>
      <AiDataNotice />
      <ProjectsHome />
    </div>
  );
}
