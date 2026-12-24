import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { AdminConsole } from '../../components/admin/admin-console';
import { en } from '../../lib/i18n/en';
import { getViewer } from '../../lib/server-session';

export const metadata: Metadata = { title: en.admin.title };

export default async function AdminPage() {
  const viewer = await getViewer();
  if (!viewer) redirect('/sign-in?next=/admin');
  if (!viewer.isAdmin) notFound();
  return (
    <div className="page-wide max-w-6xl">
      <div className="mb-8 flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="page-title">{en.admin.title}</h1>
        <a href="/admin/registry" className="btn btn-plain">
          {en.registry.adminLink}
        </a>
      </div>
      <AdminConsole />
    </div>
  );
}
