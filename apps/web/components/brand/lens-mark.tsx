import { LOCKUP } from '@omniop/brand';

/**
 * The Omniop mark (approved 2026-12-10, ADR-048): a solid disc with a liquid mint lens inside,
 * seeing clearly through the noise. On the home page the lens is alive (LivingMark).
 */
export function LensShapes() {
  return (
    <>
      <circle className="lens-disc" cx="32" cy="32" r="26" fill="currentColor" />
      <circle className="lens-drop" cx="37" cy="27" r="10" style={{ fill: 'var(--o-accent)' }} />
      <circle cx="39" cy="25" r="3" fill="#eaf7f2" />
    </>
  );
}

export function LensMark({ title, className }: { title?: string; className?: string }) {
  if (!title) {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <LensShapes />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 64" className={className} role="img">
      <title>{title}</title>
      <LensShapes />
    </svg>
  );
}

const LOCKUP_HEIGHT_EM = Number(
  (Number(LOCKUP.viewBox.split(' ')[3]) / LOCKUP.unitsPerEm).toFixed(3),
);

/** The lens with the generated wordmark, in the same layout as the brand lockup. Decorative. */
export function LensLockup({ className }: { className?: string }) {
  return (
    <svg
      viewBox={LOCKUP.viewBox}
      className={className}
      style={{ height: `${LOCKUP_HEIGHT_EM}em` }}
      aria-hidden="true"
      overflow="visible"
    >
      <g transform={LOCKUP.markTransform}>
        <LensShapes />
      </g>
      <path transform={LOCKUP.wordmarkTransform} d={LOCKUP.wordmarkPath} fill="currentColor" />
    </svg>
  );
}
