import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Receipt } from '../../../../../components/handoff/receipt';
import { en } from '../../../../../lib/i18n/en';
import { getViewer } from '../../../../../lib/server-session';

export const metadata: Metadata = { title: 'Decision receipt' };

export default async function ReceiptPage({
  params,
}: {
  params: Promise<{ id: string; handoffId: string }>;
}) {
  const { id, handoffId } = await params;
  if (!(await getViewer())) {
    redirect(`/sign-in?next=${encodeURIComponent(`/projects/${id}/handoff/${handoffId}`)}`);
  }
  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-10 sm:py-14 print:p-0">
      <h1 className="sr-only">{en.handoff.receipt}</h1>
      <Receipt projectId={id} handoffId={handoffId} />
    </div>
  );
}
