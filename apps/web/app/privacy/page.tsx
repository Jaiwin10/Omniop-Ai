import type { Metadata } from 'next';
import { LegalPage } from '../../components/legal-page';
import { privacyPolicy } from '../../lib/legal';

export const metadata: Metadata = { title: privacyPolicy.title };

// Read per request so the contact address can be set on the server without a rebuild.
export const dynamic = 'force-dynamic';

export default function Page() {
  const contact = process.env.CONTACT_EMAIL?.trim();
  return <LegalPage doc={privacyPolicy} {...(contact ? { contact } : {})} />;
}
