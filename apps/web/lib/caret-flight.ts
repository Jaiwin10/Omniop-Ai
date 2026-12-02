export const FLIGHT_MS = 520;

/**
 * The signature moment: a copy of the mark's mint point flies into the prompt and becomes its caret,
 * then the prompt receives focus. Without animation support it simply focuses the prompt.
 */
export async function flyToCaret(dot: Element, target: HTMLElement): Promise<void> {
  const focus = () => target.focus({ preventScroll: true });
  const flyer = document.createElement('span');
  if (typeof flyer.animate !== 'function') {
    focus();
    return;
  }

  const from = dot.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  const style = getComputedStyle(target);
  const caretX = to.left + (Number.parseFloat(style.paddingLeft) || 0);
  const caretY = to.top + (Number.parseFloat(style.paddingTop) || 0);
  const caretHeight = Math.round(Number.parseFloat(style.lineHeight) || 24);

  flyer.dataset.caretFlyer = '';
  flyer.setAttribute('aria-hidden', 'true');
  Object.assign(flyer.style, {
    position: 'fixed',
    left: `${from.left}px`,
    top: `${from.top}px`,
    width: `${from.width}px`,
    height: `${from.height}px`,
    borderRadius: '999px',
    background: 'var(--o-accent)',
    pointerEvents: 'none',
    zIndex: '60',
  });
  document.body.append(flyer);

  try {
    const flight = flyer.animate(
      [
        {
          transform: 'translate(0, 0)',
          width: `${from.width}px`,
          height: `${from.height}px`,
          borderRadius: '999px',
        },
        {
          transform: `translate(${caretX - from.left}px, ${caretY - from.top}px)`,
          width: '2px',
          height: `${caretHeight}px`,
          borderRadius: '1px',
        },
      ],
      { duration: FLIGHT_MS, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' },
    );
    await flight.finished;
  } catch {
    // Cancelled mid-flight (e.g. the user started typing): fall through to focusing.
  } finally {
    flyer.remove();
    focus();
  }
}
