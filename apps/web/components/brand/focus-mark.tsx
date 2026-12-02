import { focusGeometry, type MarkVariant } from '@omniop/brand';
import type { CSSProperties } from 'react';

const num = (value: number) => Number(value.toFixed(3));

type FocusMarkProps = {
  variant?: MarkVariant;
  /** Accessible name; omit when the mark is decorative (e.g. next to the wordmark). */
  title?: string;
  className?: string;
  /** Gives each circle its concentric starting offset so the entrance can glide it into place. */
  animated?: boolean;
};

function Shapes({ variant, animated }: { variant: MarkVariant; animated: boolean }) {
  const { circles, strokeWidth, dot } = focusGeometry(variant);
  return (
    <>
      {circles.map((c, index) => (
        <circle
          key={c.r}
          className="focus-orb"
          data-orb={index}
          cx={c.cx}
          cy={c.cy}
          r={c.r}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          style={
            animated
              ? ({ '--sx': `${num(32 - c.cx)}px`, '--sy': `${num(32 - c.cy)}px` } as CSSProperties)
              : undefined
          }
        />
      ))}
      <circle
        className="focus-dot"
        cx={dot.cx}
        cy={dot.cy}
        r={dot.r}
        style={{ fill: 'var(--o-accent)' }}
      />
    </>
  );
}

/** The Omniop mark: circles that meet at one point, with the mint decision point. */
export function FocusMark({
  variant = 'mark',
  title,
  className,
  animated = false,
}: FocusMarkProps) {
  const classes = ['focus-mark', className].filter(Boolean).join(' ');
  const animatedAttr = animated ? '' : undefined;
  if (!title) {
    return (
      <svg
        viewBox="0 0 64 64"
        className={classes}
        data-animated={animatedAttr}
        aria-hidden="true"
        overflow="visible"
      >
        <Shapes variant={variant} animated={animated} />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 64 64"
      className={classes}
      data-animated={animatedAttr}
      role="img"
      overflow="visible"
    >
      <title>{title}</title>
      <Shapes variant={variant} animated={animated} />
    </svg>
  );
}
