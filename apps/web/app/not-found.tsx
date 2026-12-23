import type { Metadata } from 'next';
import { MessagePage, primaryAction } from '../components/message-page';
import { en } from '../lib/i18n/en';

export const metadata: Metadata = { title: en.notFound.title };

export default function NotFound() {
  const t = en.notFound;
  return (
    <MessagePage title={t.title} lede={t.lede}>
      <a href="/" className={primaryAction}>
        {t.home}
      </a>
    </MessagePage>
  );
}
