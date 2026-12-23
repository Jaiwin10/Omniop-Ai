'use client';

import type { ReactNode } from 'react';
import type { AiProviderTier } from '../../lib/ai-tier';
import { en } from '../../lib/i18n/en';
import { useViewer } from '../viewer-provider';
import { ConversationList } from './conversation-list';

const icon = (path: ReactNode) => (
  <svg
    aria-hidden="true"
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {path}
  </svg>
);

const ICONS = {
  projects: icon(
    <>
      <path d="M3 7.5 12 3l9 4.5-9 4.5-9-4.5Z" />
      <path d="m3 12 9 4.5 9-4.5" />
      <path d="m3 16.5 9 4.5 9-4.5" />
    </>,
  ),
  models: icon(
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m20 20-4.2-4.2" />
    </>,
  ),
  compare: icon(
    <>
      <path d="M8 4v16" />
      <path d="M16 4v16" />
      <path d="M4 9h8" />
      <path d="M12 15h8" />
    </>,
  ),
  settings: icon(
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
    </>,
  ),
  tools: icon(
    <>
      <path d="m8 9-4 3 4 3" />
      <path d="m16 9 4 3-4 3" />
      <path d="m13.5 6-3 12" />
    </>,
  ),
  admin: icon(
    <>
      <path d="M12 3 4.5 6v6c0 4.5 3.2 7.8 7.5 9 4.3-1.2 7.5-4.5 7.5-9V6L12 3Z" />
    </>,
  ),
};

function NavLink({ href, label, children }: { href: string; label: string; children: ReactNode }) {
  return (
    <li>
      <a
        href={href}
        className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-muted text-sm transition-colors duration-150 hover:bg-raised hover:text-fg"
      >
        <span className="text-muted">{children}</span>
        {label}
      </a>
    </li>
  );
}

/**
 * The chat's left side (ADR-061): new chat, search and conversations, then the rest of Omniop
 * (projects, models, settings, coding tools) and where to read how data is used.
 */
export function ChatSidebar({
  activeId,
  refreshKey,
  tier,
}: {
  activeId: string | null;
  refreshKey: number;
  tier: AiProviderTier;
}) {
  const t = en.chat.sidebar;
  const viewer = useViewer();
  const isAdmin = viewer.status === 'ready' && viewer.viewer?.isAdmin === true;
  return (
    <div className="flex h-full min-h-0 flex-col gap-5">
      <ConversationList activeId={activeId} refreshKey={refreshKey} />
      <nav aria-label={t.explore} className="border-line border-t pt-4">
        <h2 className="px-3 pb-1 font-mono text-[length:var(--o-text-label)] text-muted uppercase tracking-[var(--o-tracking-label)]">
          {t.explore}
        </h2>
        <ul className="space-y-0.5">
          <NavLink href="/projects" label={t.projects}>
            {ICONS.projects}
          </NavLink>
          <NavLink href="/models" label={t.models}>
            {ICONS.models}
          </NavLink>
          <NavLink href="/models/compare" label={t.compare}>
            {ICONS.compare}
          </NavLink>
        </ul>
      </nav>
      <nav aria-label={t.you} className="border-line border-t pt-4">
        <h2 className="px-3 pb-1 font-mono text-[length:var(--o-text-label)] text-muted uppercase tracking-[var(--o-tracking-label)]">
          {t.you}
        </h2>
        <ul className="space-y-0.5">
          <NavLink href="/account" label={t.settings}>
            {ICONS.settings}
          </NavLink>
          <NavLink href="/account#account-coding-tools" label={t.codingTools}>
            {ICONS.tools}
          </NavLink>
          {isAdmin ? (
            <NavLink href="/admin" label={t.admin}>
              {ICONS.admin}
            </NavLink>
          ) : null}
        </ul>
      </nav>
      <p className="mt-auto px-3 pb-2 text-muted text-xs leading-relaxed">
        {tier === 'free' ? t.dataFree : t.dataPaid}{' '}
        <a href="/privacy" className="underline underline-offset-4 hover:text-fg">
          {t.dataLink}
        </a>
      </p>
    </div>
  );
}
