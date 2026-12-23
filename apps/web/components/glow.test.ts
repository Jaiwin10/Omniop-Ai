import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GLOW_MAX } from './glow';

const css = readFileSync('packages/ui/src/tokens.css', 'utf8');
const [, dark = '', light = ''] = css.split(/\[data-theme="(?:dark|light)"\] \{/);
type Rgb = number[];
const token = (block: string, name: string): Rgb => {
  const hex = block.match(new RegExp(`--o-${name}: #([0-9a-f]{6});`))?.[1] ?? '';
  return [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
};
const mix = (a: Rgb, b: Rgb, k: number) => a.map((v, i) => v + ((b[i] ?? 0) - v) * k);
const luminance = (c: Rgb) =>
  c
    .map((v) => v / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * ([0.2126, 0.7152, 0.0722][i] ?? 0), 0);
const contrast = (a: Rgb, b: Rgb) => {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

describe('the glow behind every page', () => {
  it.each([
    ['dark', dark, GLOW_MAX.dark],
    ['light', light, GLOW_MAX.light],
  ] as const)('keeps text readable where it is brightest (%s)', (_name, block, max) => {
    const brightest = mix(token(block, 'bg'), token(block, 'accent'), max);
    expect(contrast(token(block, 'text-muted'), brightest)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token(block, 'accent-text'), brightest)).toBeGreaterThanOrEqual(4.5);
    // The chat's sidebar is 35% surface over the glow.
    const sidebar = mix(brightest, token(block, 'surface'), 0.35);
    expect(contrast(token(block, 'text-muted'), sidebar)).toBeGreaterThanOrEqual(4.5);
  });
});
