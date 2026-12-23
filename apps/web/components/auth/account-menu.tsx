'use client';

import { useEffect, useRef, useState } from 'react';
import { signOut } from '../../lib/auth-client';
import { en } from '../../lib/i18n/en';
import { useViewer } from '../viewer-provider';

const item =
  'flex min-h-11 w-full items-center rounded-xl px-3 text-left text-fg text-sm hover:bg-raised';

/** Sign in, or the signed-in person's menu. Known in the browser, so pages can stay static. */
export function AccountMenu() {
  const t = en.accountMenu;
  const viewer = useViewer();
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  // A fixed slot, so the header does not shift once the session is known.
  if (viewer.status === 'loading') return <span aria-hidden="true" className="block h-11 w-18" />;

  if (!viewer.viewer) {
    return (
      <a
        href="/sign-in"
        className="inline-flex min-h-11 min-w-18 items-center justify-center rounded-full px-4 text-fg text-sm hover:bg-raised"
      >
        {t.signIn}
      </a>
    );
  }

  const me = viewer.viewer;
  return (
    <div ref={container} className="relative">
      <button
        type="button"
        aria-label={t.menu}
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((value) => !value)}
        className="grid size-11 place-items-center rounded-full hover:bg-raised"
      >
        <span
          aria-hidden="true"
          className="grid size-8 place-items-center rounded-full bg-raised font-medium text-fg text-sm"
        >
          {me.user.email.charAt(0).toUpperCase()}
        </span>
      </button>
      {open ? (
        <div className="absolute top-full right-0 z-40 mt-2 w-60 rounded-2xl border border-line bg-surface p-2 shadow-[var(--o-shadow-pop)]">
          <p className="truncate px-3 py-2 text-muted text-sm">{me.user.email}</p>
          <a href="/projects" className={item}>
            {en.projects.navLink}
          </a>
          <a href="/chat" className={item}>
            {en.chat.navLink}
          </a>
          <a href="/models" className={item}>
            {en.models.navLink}
          </a>
          <a href="/check" className={item}>
            {en.check.navLink}
          </a>
          <a href="/account" className={item}>
            {t.account}
          </a>
          {me.isAdmin ? (
            <a href="/admin" className={item}>
              {t.admin}
            </a>
          ) : null}
          <button
            type="button"
            className={item}
            onClick={async () => {
              await signOut();
              window.location.assign('/');
            }}
          >
            {t.signOut}
          </button>
        </div>
      ) : null}
    </div>
  );
}
