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
      <div className="mb-8 flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="font-medium text-3xl tracking-[-0.03em]">{en.admin.title}</h1>
        <a
          href="/admin/registry"
          className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-4 text-sm hover:bg-raised"
        >
          {en.registry.adminLink}
        </a>
      </div>
      <AdminConsole />
    </div>
  );
}
