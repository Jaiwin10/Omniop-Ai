export type MarkVariant = 'mark' | 'glyph';
export type Circle = { cx: number; cy: number; r: number };
export type FocusGeometry = { circles: Circle[]; strokeWidth: number; dot: Circle };

/** Unit vector from the artboard centre to the meeting point: 45° up and to the right. */
const TOWARD_MEETING_POINT = { x: Math.SQRT1_2, y: -Math.SQRT1_2 };
const CENTRE = 32;

const SPEC: Record<MarkVariant, { radii: number[]; strokeWidth: number; dotRadius: number }> = {
  // Full mark: the three layers (models, services, infrastructure).
  mark: { radii: [27, 18, 9], strokeWidth: 3.6, dotRadius: 4.4 },
  // Glyph for 32px and below: two heavier circles survive tiny sizes.
  glyph: { radii: [24, 11], strokeWidth: 7, dotRadius: 7 },
};

/**
 * The Focus mark: circles of decreasing size, each internally tangent to the outer circle at a
 * single meeting point, where the mint dot sits. The outer circle is centred on the 64-unit
 * artboard; the others are pulled toward the meeting point until they touch it.
 */
export function focusGeometry(variant: MarkVariant = 'mark'): FocusGeometry {
  const { radii, strokeWidth, dotRadius } = SPEC[variant];
  const outer = radii[0] ?? 0;
  const meet = {
    x: CENTRE + outer * TOWARD_MEETING_POINT.x,
    y: CENTRE + outer * TOWARD_MEETING_POINT.y,
  };
  return {
    circles: radii.map((r) => ({
      cx: meet.x - r * TOWARD_MEETING_POINT.x,
      cy: meet.y - r * TOWARD_MEETING_POINT.y,
      r,
    })),
    strokeWidth,
    dot: { cx: meet.x, cy: meet.y, r: dotRadius },
  };
}
