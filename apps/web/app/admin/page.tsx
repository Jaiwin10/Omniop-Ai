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
    <div className="mx-auto w-full max-w-4xl px-5 py-12 sm:py-16">
      <h1 className="mb-8 font-medium text-3xl tracking-[-0.03em]">{en.admin.title}</h1>
      <AdminConsole />
    </div>
  );
}
