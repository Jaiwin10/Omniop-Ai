'use client';

import { useEffect, useRef, useState } from 'react';
import { en } from '../../lib/i18n/en';

export type PlanSection = { id: string; label: string };

/**
 * The plan's contents: beside the page on wide screens, a bar along the top on narrow ones. It
 * follows the reader, marking the section on screen.
 */
export function PlanNav({ sections }: { sections: PlanSection[] }) {
  const [current, setCurrent] = useState(sections[0]?.id ?? '');
  const list = useRef<HTMLUListElement>(null);
  const ids = sections.map((s) => s.id).join(' ');

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const order = ids.split(' ');
    const visible = new Set<string>();
    // A new first section (the answer, once it exists) is where the page now starts; the observer
    // corrects this at once when the reader is further down.
    setCurrent(order[0] ?? '');
    // The band just under the top of the window: whichever section crosses it is being read.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id);
          else visible.delete(entry.target.id);
        }
        const first = order.find((id) => visible.has(id));
        if (first) setCurrent(first);
      },
      { rootMargin: '-20% 0px -70% 0px' },
    );
    for (const id of order) {
      const section = document.getElementById(id);
      if (section) observer.observe(section);
    }
    return () => observer.disconnect();
  }, [ids]);

  // Keep the marked link in view inside the narrow bar, moving only the bar, never the page.
  useEffect(() => {
    const bar = list.current;
    const link = bar?.querySelector<HTMLElement>(`a[href="#${current}"]`);
    if (!bar || !link || bar.scrollWidth <= bar.clientWidth) return;
    bar.scrollLeft = link.offsetLeft - (bar.clientWidth - link.offsetWidth) / 2;
  }, [current]);

  return (
    <nav
      aria-label={en.planNav.label}
      className="-mx-5 sticky top-0 z-20 border-line border-b bg-canvas/30 backdrop-blur-2xl lg:top-8 lg:bg-transparent lg:backdrop-blur-none lg:mx-0 lg:self-start lg:border-0"
    >
      <ul
        ref={list}
        className="relative flex gap-1 overflow-x-auto px-5 py-2 [scrollbar-width:none] lg:flex-col lg:overflow-visible lg:p-0"
      >
        {sections.map((s) => (
          <li key={s.id} className="shrink-0">
            <a
              href={`#${s.id}`}
              aria-current={s.id === current ? 'location' : undefined}
              className="flex min-h-11 items-center whitespace-nowrap rounded-full px-4 text-muted text-sm transition-colors duration-150 hover:text-fg aria-[current]:bg-raised aria-[current]:text-fg lg:min-h-10"
            >
              {s.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
