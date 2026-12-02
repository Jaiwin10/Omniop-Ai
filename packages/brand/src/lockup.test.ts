import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LOCKUP } from './lockup-data';

describe('LOCKUP (generated with the brand assets)', () => {
  it('keeps the brand proportions: mark 1.04em, gap 0.36em, tracking -0.045em', () => {
    expect(LOCKUP.markEm).toBe(1.04);
    expect(LOCKUP.gapEm).toBe(0.36);
    expect(LOCKUP.trackingEm).toBe(-0.045);
    expect(LOCKUP.markTransform).toContain(
      `scale(${Number(((LOCKUP.markEm * LOCKUP.unitsPerEm) / 64).toFixed(2))})`,
    );
  });

  it('describes a finite viewBox in font units and a real outline', () => {
    const box = LOCKUP.viewBox.split(' ').map(Number);
    expect(box).toHaveLength(4);
    expect(box.every(Number.isFinite)).toBe(true);
    expect(LOCKUP.wordmarkPath).toMatch(/^M/);
  });

  it.each(['dark', 'light'])(
    'matches the committed %s lockup asset (regenerate both together)',
    (theme) => {
      const asset = readFileSync(
        new URL(`../../../docs/brand/assets/omniop-lockup-${theme}.svg`, import.meta.url),
        'utf8',
      );
      expect(asset).toContain(`viewBox="${LOCKUP.viewBox}"`);
      expect(asset).toContain(`transform="${LOCKUP.markTransform}"`);
      expect(asset).toContain(`d="${LOCKUP.wordmarkPath}"`);
    },
  );
});
