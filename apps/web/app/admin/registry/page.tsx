import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { RegistryConsole } from '../../../components/admin/registry/registry-console';
import { ArrowLeftIcon } from '../../../components/icons';
import { en } from '../../../lib/i18n/en';
import { getViewer } from '../../../lib/server-session';

export const metadata: Metadata = { title: en.registry.title };

export default async function AdminRegistryPage() {
  const viewer = await getViewer();
  if (!viewer) redirect('/sign-in?next=/admin/registry');
  if (!viewer.isAdmin) notFound();
  return (
    <div className="page-wide max-w-6xl">
      <a href="/admin" className="btn btn-quiet -ml-3">
        <ArrowLeftIcon />
        {en.admin.title}
      </a>
      <h1 className="page-title mt-1">{en.registry.title}</h1>
      <p className="page-lede mb-8">{en.registry.lede}</p>
      <RegistryConsole />
    </div>
  );
}
