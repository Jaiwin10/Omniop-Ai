'use client';

import {
  ConversationList as ConversationListSchema,
  type ConversationSummary,
} from '@omniop/contracts';
import { useEffect, useId, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { en } from '../../lib/i18n/en';
import { PlusIcon, SearchIcon } from './icons';

type Group = keyof typeof en.chat.groups;

/** Which date group a conversation falls in, by its last update in the reader's own time zone. */
export function groupOf(updatedAt: string, now = new Date()): Group {
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(now) - day(new Date(updatedAt))) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 7) return 'week';
  return 'older';
}

/** The person's conversations, newest first, with search. */
export function ConversationList(props: { activeId: string | null; refreshKey: number }) {
  const t = en.chat;
  const id = useId();
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<ConversationSummary[] | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: refreshKey re-runs the search after a reply changes the list.
  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(
      async () => {
        const q = query.trim();
        const result = await apiRequest(
          `/v1/chat/conversations${q ? `?q=${encodeURIComponent(q)}` : ''}`,
          {},
          ConversationListSchema,
        );
        if (!cancelled && result.ok) setItems(result.data.conversations);
      },
      query ? 250 : 0,
    );
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, props.refreshKey]);

  const order: Group[] = ['today', 'yesterday', 'week', 'older'];
  const groups = order
    .map((key) => ({ key, items: (items ?? []).filter((i) => groupOf(i.updatedAt) === key) }))
    .filter((group) => group.items.length > 0);

  return (
    <nav aria-labelledby={`${id}-title`} className="flex min-h-0 flex-1 flex-col gap-3">
      <h2 id={`${id}-title`} className="sr-only">
        {t.conversations}
      </h2>
      <a
        href="/chat"
        className="group/new inline-flex min-h-11 items-center gap-2 rounded-full border border-line-strong px-4 font-medium text-sm transition-colors duration-150 hover:border-focus hover:bg-raised"
      >
        <span className="text-accent-fg transition-transform duration-200 group-hover/new:rotate-90">
          <PlusIcon />
        </span>
        {t.newChat}
      </a>
      <label htmlFor={`${id}-search`} className="sr-only">
        {t.search}
      </label>
      <div className="relative">
        <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-faint">
          <SearchIcon />
        </span>
        <input
          id={`${id}-search`}
          type="search"
          value={query}
          placeholder={t.search}
          onChange={(event) => setQuery(event.target.value)}
          className="block min-h-11 w-full rounded-full border border-line bg-surface pr-4 pl-10 text-fg text-sm placeholder:text-faint focus-visible:border-focus"
        />
      </div>
      {items === null ? null : items.length === 0 ? (
        <p className="px-1 text-muted text-sm">{query ? t.noMatches : t.noConversations}</p>
      ) : (
        <div className="-mx-1 min-h-0 flex-1 space-y-4 overflow-y-auto px-1 pb-2">
          {groups.map((group) => (
            <section key={group.key} aria-label={t.groups[group.key]}>
              <h3 className="px-3 pb-1 font-mono text-[length:var(--o-text-label)] text-muted uppercase tracking-[var(--o-tracking-label)]">
                {t.groups[group.key]}
              </h3>
              <ul className="space-y-0.5">
                {group.items.map((item) => (
                  <li key={item.id}>
                    <a
                      href={`/chat/${item.id}`}
                      aria-current={item.id === props.activeId ? 'page' : undefined}
                      className="relative flex min-h-11 items-center rounded-xl px-3 text-muted text-sm transition-colors duration-150 hover:bg-raised hover:text-fg aria-[current=page]:bg-selected aria-[current=page]:text-fg aria-[current=page]:before:absolute aria-[current=page]:before:top-1/2 aria-[current=page]:before:left-0 aria-[current=page]:before:h-4 aria-[current=page]:before:w-[3px] aria-[current=page]:before:-translate-y-1/2 aria-[current=page]:before:rounded-full aria-[current=page]:before:bg-accent"
                    >
                      <span className="truncate">{item.title}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </nav>
  );
}
