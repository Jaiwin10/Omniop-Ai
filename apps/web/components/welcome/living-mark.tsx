'use client';

import { useEffect, useRef, useState } from 'react';
import { en } from '../../lib/i18n/en';

/** Focuses the home prompt (the composer marks its textarea with data-welcome-prompt). */
export function focusWelcomePrompt() {
  const prompt = document.querySelector<HTMLTextAreaElement>('[data-welcome-prompt]');
  if (!prompt) return;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  prompt.scrollIntoView?.({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
  prompt.focus({ preventScroll: true });
}

const REST = { x: 5, y: -5 };
const GREETING = en.welcome.greeting;

/**
 * The living mark: the mint lens springs toward the pointer, stretches along its motion, and a
 * small droplet trails behind; when nobody moves it drifts. It greets you, and clicking it takes
 * you to the prompt. With reduced motion it stays still. It pauses while off screen.
 */
export function LivingMark({ className }: { className?: string }) {
  const t = en.welcome;
  const root = useRef<HTMLButtonElement>(null);
  const drop = useRef<SVGEllipseElement>(null);
  const tail = useRef<SVGCircleElement>(null);
  const glint = useRef<SVGCircleElement>(null);
  const [said, setSaid] = useState('');

  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (reduce) {
      setSaid(GREETING);
      return;
    }
    let typing = 0;
    const start = window.setTimeout(() => {
      let i = 0;
      typing = window.setInterval(() => {
        i += 1;
        setSaid(GREETING.slice(0, i));
        if (i >= GREETING.length) window.clearInterval(typing);
      }, 38);
    }, 1600);

    const pointer = { x: 0, y: 0, at: 0 };
    const onMove = (event: PointerEvent) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.at = performance.now();
    };
    window.addEventListener('pointermove', onMove, { passive: true });

    let visible = true;
    const observer =
      typeof IntersectionObserver === 'function'
        ? new IntersectionObserver(([entry]) => {
            visible = entry?.isIntersecting ?? true;
          })
        : null;
    if (root.current) observer?.observe(root.current);

    const p = { ...REST };
    const v = { x: 0, y: 0 };
    const q = { ...REST };
    let frame = 0;
    const step = (now: number) => {
      frame = requestAnimationFrame(step);
      const el = root.current;
      if (!el || !visible || document.hidden) return;
      const r = el.getBoundingClientRect();
      let tx: number;
      let ty: number;
      if (!pointer.at || now - pointer.at > 2600) {
        const k = now / 1000;
        tx = Math.cos(k * 0.7) * 7 + 2;
        ty = Math.sin(k * 1.1) * 5 - 3;
      } else {
        const dx = pointer.x - (r.left + r.width / 2);
        const dy = pointer.y - (r.top + r.height / 2);
        const dist = Math.hypot(dx, dy) || 1;
        const reach = 11 * Math.min(1, dist / (r.width * 1.4) + 0.25);
        tx = (dx / dist) * reach;
        ty = (dy / dist) * reach;
      }
      v.x = (v.x + (tx - p.x) * 0.07) * 0.8;
      v.y = (v.y + (ty - p.y) * 0.07) * 0.8;
      p.x += v.x;
      p.y += v.y;
      const m = Math.hypot(p.x, p.y);
      if (m > 12) {
        p.x *= 12 / m;
        p.y *= 12 / m;
      }
      const speed = Math.hypot(v.x, v.y);
      const stretch = 1 + Math.min(0.5, speed * 0.32);
      const angle = (Math.atan2(v.y, v.x) * 180) / Math.PI;
      drop.current?.setAttribute(
        'transform',
        `translate(${32 + p.x} ${32 + p.y}) rotate(${angle}) scale(${stretch} ${1 / stretch})`,
      );
      q.x += (p.x - q.x) * 0.09;
      q.y += (p.y - q.y) * 0.09;
      tail.current?.setAttribute('cx', String(32 + q.x));
      tail.current?.setAttribute('cy', String(32 + q.y));
      glint.current?.setAttribute('cx', String(34.5 + p.x * 1.05));
      glint.current?.setAttribute('cy', String(29.5 + p.y * 1.05));
    };
    frame = requestAnimationFrame(step);

    return () => {
      window.clearTimeout(start);
      window.clearInterval(typing);
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onMove);
      observer?.disconnect();
    };
  }, []);

  return (
    <div className={['welcome-mark relative', className].filter(Boolean).join(' ')}>
      <button
        ref={root}
        type="button"
        aria-label={t.markLabel}
        onClick={focusWelcomePrompt}
        className="living-mark block size-full rounded-full text-fg"
      >
        <svg viewBox="0 0 64 64" aria-hidden="true" overflow="visible" className="size-full">
          <circle className="lens-disc" cx="32" cy="32" r="26" fill="currentColor" />
          <circle ref={tail} cx="37" cy="27" r="4.2" style={{ fill: 'var(--o-accent)' }} />
          <ellipse
            ref={drop}
            className="focus-dot"
            rx="10"
            ry="10"
            transform="translate(37 27)"
            style={{ fill: 'var(--o-accent)' }}
          />
          <circle ref={glint} cx="39" cy="25" r="2.8" fill="#eaf7f2" />
        </svg>
      </button>
      <span className="lens-say" data-on={said ? '' : undefined} aria-hidden="true">
        {said}
      </span>
    </div>
  );
}
