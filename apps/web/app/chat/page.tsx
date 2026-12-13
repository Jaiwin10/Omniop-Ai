import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ChatView } from '../../components/chat/chat-view';
import { aiProviderTier } from '../../lib/ai-tier';
import { en } from '../../lib/i18n/en';
import { getViewer } from '../../lib/server-session';

export const metadata: Metadata = { title: en.chat.title };

export default async function ChatPage() {
  const viewer = await getViewer();
  if (!viewer) redirect('/sign-in?next=/chat');
  return <ChatView conversationId={null} aiTier={aiProviderTier()} />;
}
