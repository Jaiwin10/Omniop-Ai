'use client';

import {
  ConversationList as ConversationListSchema,
  type ConversationSummary,
} from '@omniop/contracts';
import { useEffect, useId, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { en } from '../../lib/i18n/en';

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

  return (
    <nav aria-labelledby={`${id}-title`} className="flex min-h-0 flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 id={`${id}-title`} className="font-medium text-sm">
          {t.conversations}
        </h2>
        <a
          href="/chat"
          className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-4 text-sm hover:bg-raised"
        >
          {t.newChat}
        </a>
      </div>
      <label htmlFor={`${id}-search`} className="sr-only">
        {t.search}
      </label>
      <input
        id={`${id}-search`}
        type="search"
        value={query}
        placeholder={t.search}
        onChange={(event) => setQuery(event.target.value)}
        className="block min-h-11 w-full rounded-xl border border-line-strong bg-surface px-4 text-fg text-sm focus-visible:border-focus"
      />
      {items === null ? null : items.length === 0 ? (
        <p className="px-1 text-muted text-sm">{query ? t.noMatches : t.noConversations}</p>
      ) : (
        <ul className="-mx-1 min-h-0 space-y-0.5 overflow-y-auto">
          {items.map((item) => (
            <li key={item.id}>
              <a
                href={`/chat/${item.id}`}
                aria-current={item.id === props.activeId ? 'page' : undefined}
                className="flex min-h-11 items-center truncate rounded-xl px-3 text-muted text-sm hover:bg-raised hover:text-fg aria-[current=page]:bg-selected aria-[current=page]:text-fg"
              >
                <span className="truncate">{item.title}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </nav>
  );
}
