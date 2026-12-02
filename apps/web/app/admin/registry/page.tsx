import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { RegistryConsole } from '../../../components/admin/registry/registry-console';
import { en } from '../../../lib/i18n/en';
import { getViewer } from '../../../lib/server-session';

export const metadata: Metadata = { title: en.registry.title };

export default async function AdminRegistryPage() {
  const viewer = await getViewer();
  if (!viewer) redirect('/sign-in?next=/admin/registry');
  if (!viewer.isAdmin) notFound();
  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-12 sm:py-16">
      <a
        href="/admin"
        className="-ml-1 inline-flex min-h-11 items-center px-1 text-muted text-sm underline-offset-4 hover:underline"
      >
        ← {en.admin.title}
      </a>
      <h1 className="mt-1 mb-3 font-medium text-3xl tracking-[-0.03em]">{en.registry.title}</h1>
      <p className="mb-8 max-w-prose text-muted">{en.registry.lede}</p>
      <RegistryConsole />
    </div>
  );
}
