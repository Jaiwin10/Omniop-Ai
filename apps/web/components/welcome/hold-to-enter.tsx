'use client';

import { useEffect, useRef, useState } from 'react';

const HOLD_MS = 1300;

/**
 * Press and hold anywhere on the first screen (not on a button or link): a mint ring fills
 * around the pointer, and when it closes the page glides down into the story. Moving more than a
 * few pixels (scrolling on a phone) or letting go cancels it. Off with reduced motion.
 */
export function HoldToEnter({ target }: { target: string }) {
  const [ring, setRing] = useState<{ x: number; y: number; p: number } | null>(null);
  const area = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = area.current?.parentElement;
    if (!el) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    let start = 0;
    let origin = { x: 0, y: 0 };
    let frame = 0;
    const stop = () => {
      start = 0;
      cancelAnimationFrame(frame);
      setRing(null);
    };
    const enter = () => {
      stop();
      document.getElementById(target)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    const tick = (now: number) => {
      if (!start) return;
      const p = Math.min(1, (now - start) / HOLD_MS);
      setRing({ ...origin, p });
      if (p >= 1) {
        enter();
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    // Letting go after holding long enough counts, even if a busy device has not drawn the
    // closing frame yet.
    const onUp = () => {
      if (start && performance.now() - start >= HOLD_MS) enter();
      else stop();
    };
    const onDown = (event: PointerEvent) => {
      if ((event.target as Element).closest('button, a, input, textarea')) return;
      origin = { x: event.clientX, y: event.clientY };
      start = performance.now();
      frame = requestAnimationFrame(tick);
    };
    const onMove = (event: PointerEvent) => {
      if (start && Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 10) stop();
    };
    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', stop);
    window.addEventListener('scroll', stop, { passive: true });
    return () => {
      stop();
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', stop);
      window.removeEventListener('scroll', stop);
    };
  }, [target]);

  const r = 22;
  const circumference = 2 * Math.PI * r;
  return (
    <div ref={area} aria-hidden="true">
      {ring ? (
        <svg
          aria-hidden="true"
          className="pointer-events-none fixed z-50"
          style={{ left: ring.x - 26, top: ring.y - 26 }}
          width="52"
          height="52"
          viewBox="0 0 52 52"
        >
          <circle
            cx="26"
            cy="26"
            r={r}
            fill="none"
            stroke="var(--o-accent)"
            strokeWidth="2"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - ring.p)}
            transform="rotate(-90 26 26)"
          />
        </svg>
      ) : null}
    </div>
  );
}
