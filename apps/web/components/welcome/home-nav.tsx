'use client';

import { useEffect, useRef, useState } from 'react';
import { en } from '../../lib/i18n/en';
import { LensMark } from '../brand/lens-mark';
import { focusWelcomePrompt } from './living-mark';

/**
 * Once the first screen has lifted away, a frosted bar slides in with the mark, the sections and
 * Start; a mint line along the top shows how far down the page you are. Hidden (and out of the tab
 * order) on the first screen.
 */
export function HomeNav() {
  const t = en.welcome.nav;
  const [shown, setShown] = useState(false);
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let ticking = false;
    const update = () => {
      ticking = false;
      const y = window.scrollY;
      setShown(y > window.innerHeight * 0.72);
      const max = document.documentElement.scrollHeight - window.innerHeight;
      bar.current?.style.setProperty('--progress', String(max > 0 ? Math.min(1, y / max) : 0));
    };
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return (
    <>
      <div ref={bar} aria-hidden="true" className="home-progress" />
      <nav aria-label={t.label} className="home-nav" data-shown={shown ? '' : undefined}>
        <a
          href="#top"
          className="flex min-h-11 items-center gap-2 px-2 font-medium tracking-[-0.03em]"
        >
          <LensMark className="size-6 text-fg" />
          <span>{en.welcome.name}</span>
        </a>
        <a href="#why" className="home-nav-link">
          {t.why}
        </a>
        <a href="#how" className="home-nav-link">
          {t.how}
        </a>
        <a href="#ask" className="home-nav-link">
          {t.ask}
        </a>
        <button
          type="button"
          onClick={focusWelcomePrompt}
          className="ml-1 inline-flex min-h-11 items-center rounded-full bg-accent px-5 font-medium text-on-accent text-sm"
        >
          {t.start}
        </button>
      </nav>
    </>
  );
}
