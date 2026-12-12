'use client';

import { type ReactNode, useEffect, useRef } from 'react';

/**
 * The first screen's centrepiece. As you scroll down it lifts, shrinks a little and fades, so the
 * page turns from the entrance into the story. Still with reduced motion.
 */
export function HomeStage({ children, className }: { children: ReactNode; className?: string }) {
  const stage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    let ticking = false;
    const update = () => {
      ticking = false;
      const p = Math.min(1, Math.max(0, window.scrollY / (window.innerHeight * 0.8)));
      el.style.transform = p ? `translateY(${-p * 90}px) scale(${1 - p * 0.1})` : '';
      el.style.opacity = p ? String(Math.max(0, 1 - p * 1.3)) : '';
    };
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div ref={stage} className={className} style={{ willChange: 'transform, opacity' }}>
      {children}
    </div>
  );
}
