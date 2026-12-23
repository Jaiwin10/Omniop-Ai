'use client';

import { useEffect } from 'react';
import { MessagePage, primaryAction, secondaryAction } from '../components/message-page';
import { en } from '../lib/i18n/en';
import { readStorage } from '../lib/storage';
import { applyTheme, resolveTheme, THEME_STORAGE_KEY } from '../lib/theme';

/** Shown when a page fails to render, most often because Omniop's service is away (KI-115). */
export default function PageError({ error }: { error: Error & { digest?: string } }) {
  const t = en.pageError;
  // After a server error the browser draws the document anew, without the script that applies the
  // stored theme before the first paint.
  useEffect(() => applyTheme(resolveTheme(readStorage(THEME_STORAGE_KEY))), []);
  return (
    <MessagePage title={t.title} lede={t.lede}>
      {/* A full reload: the failure is usually on the server, which a client re-render cannot redo. */}
      <button type="button" className={primaryAction} onClick={() => window.location.reload()}>
        {t.retry}
      </button>
      <a href="/status" className={secondaryAction}>
        {t.status}
      </a>
      {error.digest ? (
        <p className="w-full text-muted text-sm">{t.reference(error.digest)}</p>
      ) : null}
    </MessagePage>
  );
}
