import { describe, expect, it } from 'vitest';
import { focusGeometry } from './geometry';

const distance = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);

describe('focusGeometry', () => {
  for (const variant of ['mark', 'glyph'] as const) {
    it(`${variant}: every circle touches the outer circle from inside at the mint point`, () => {
      const { circles, dot } = focusGeometry(variant);
      const [outer, ...inner] = circles;
      if (!outer) throw new Error('no outer circle');
      for (const circle of inner) {
        const gap = distance(outer.cx, outer.cy, circle.cx, circle.cy) - (outer.r - circle.r);
        expect(Math.abs(gap)).toBeLessThan(1e-9);
      }
      for (const circle of circles) {
        expect(Math.abs(distance(circle.cx, circle.cy, dot.cx, dot.cy) - circle.r)).toBeLessThan(
          1e-9,
        );
      }
    });

    it(`${variant}: fits inside the 64-unit artboard`, () => {
      const { circles, strokeWidth, dot } = focusGeometry(variant);
      for (const c of circles) {
        const reach = c.r + strokeWidth / 2;
        expect(c.cx - reach).toBeGreaterThanOrEqual(0);
        expect(c.cy - reach).toBeGreaterThanOrEqual(0);
        expect(c.cx + reach).toBeLessThanOrEqual(64);
        expect(c.cy + reach).toBeLessThanOrEqual(64);
      }
      expect(dot.cx + dot.r).toBeLessThanOrEqual(64);
      expect(dot.cy - dot.r).toBeGreaterThanOrEqual(0);
    });
  }

  it('uses the specified radii and weights', () => {
    const mark = focusGeometry('mark');
    expect(mark.circles.map((c) => c.r)).toEqual([27, 18, 9]);
    expect(mark.strokeWidth).toBe(3.6);
    expect(mark.dot.r).toBe(4.4);
    const glyph = focusGeometry('glyph');
    expect(glyph.circles.map((c) => c.r)).toEqual([24, 11]);
    expect(glyph.strokeWidth).toBe(7);
    expect(glyph.dot.r).toBe(7);
  });

  it('places the meeting point at 45° up and to the right of centre', () => {
    const { dot } = focusGeometry('mark');
    expect(dot.cx - 32).toBeCloseTo(32 - dot.cy, 9);
    expect(dot.cx).toBeGreaterThan(32);
  });
});
