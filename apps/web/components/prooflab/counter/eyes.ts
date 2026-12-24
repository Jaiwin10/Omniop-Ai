import { type RefObject, useCallback, useEffect } from 'react';

const still = () =>
  typeof matchMedia !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Where the characters look. Moved straight on the elements, not through React, because it
 * follows every pointer move. Returns a way to point all eyes at an element.
 */
export function useEyes(stage: RefObject<HTMLElement | null>, busy: boolean) {
  const look = useCallback(
    (x: number, y: number) => {
      for (const figure of stage.current?.querySelectorAll('[data-figure]') ?? []) {
        const eye = figure.querySelector<SVGCircleElement>('[data-eye]');
        const pupil = figure.querySelector<SVGGElement>('[data-pupil]');
        if (!eye || !pupil) continue;
        const box = eye.getBoundingClientRect();
        const dx = x - (box.left + box.width / 2);
        const dy = y - (box.top + box.height / 2);
        const far = Math.hypot(dx, dy) || 1;
        const reach = Math.min(1, far / 160) * Number(eye.getAttribute('r')) * 0.48;
        pupil.style.transform = `translate(${(dx / far) * reach}px, ${(dy / far) * reach}px)`;
      }
    },
    [stage],
  );

  useEffect(() => {
    if (busy || still()) return;
    const follow = (e: PointerEvent) => look(e.clientX, e.clientY);
    addEventListener('pointermove', follow, { passive: true });
    return () => removeEventListener('pointermove', follow);
  }, [busy, look]);

  // Now and then one of them blinks.
  useEffect(() => {
    if (still()) return;
    const timer = setInterval(() => {
      if (document.hidden) return;
      const figures = stage.current?.querySelectorAll<HTMLElement>('[data-figure]');
      const one = figures?.[Math.floor(Math.random() * figures.length)];
      if (!one) return;
      one.dataset.blink = '';
      setTimeout(() => delete one.dataset.blink, 130);
    }, 1700);
    return () => clearInterval(timer);
  }, [stage]);

  return useCallback(
    (el: Element | null | undefined) => {
      if (!el || still()) return;
      const box = el.getBoundingClientRect();
      look(box.left + box.width / 2, box.top + box.height / 2);
    },
    [look],
  );
}
