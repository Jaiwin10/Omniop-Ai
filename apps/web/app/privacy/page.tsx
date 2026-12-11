import type { Metadata } from 'next';
import { LegalPage } from '../../components/legal-page';
import { aiProviderTier } from '../../lib/ai-tier';
import { privacyPolicyFor } from '../../lib/legal';

export const metadata: Metadata = { title: 'Privacy policy' };

// Read per request so the contact address can be set on the server without a rebuild.
export const dynamic = 'force-dynamic';

export default function Page() {
  const contact = process.env.CONTACT_EMAIL?.trim();
  return <LegalPage doc={privacyPolicyFor(aiProviderTier())} {...(contact ? { contact } : {})} />;
}
