import { describe, expect, it } from 'vitest';
import { BRAND } from './palette';
import { appIconSvg, markSvg } from './svg';

describe('markSvg', () => {
  it('renders the full mark as three circles plus the mint point in a 64 viewBox', () => {
    const svg = markSvg({ stroke: '#EDEDEB', accent: '#3DF2A9' });
    expect(svg).toContain('viewBox="0 0 64 64"');
    expect(svg.match(/<circle/g)).toHaveLength(4);
    expect(svg).toContain('fill="#3DF2A9"');
    expect(svg).not.toContain('NaN');
  });

  it('renders the glyph as two circles plus the point', () => {
    expect(
      markSvg({ variant: 'glyph', stroke: '#000', accent: '#0a6' }).match(/<circle/g),
    ).toHaveLength(3);
  });

  it('is a labelled image when given a title, with the title escaped', () => {
    const svg = markSvg({ stroke: '#000', accent: '#0a6', title: 'Omniop <AI>' });
    expect(svg).toContain('role="img"');
    expect(svg).toContain('<title>Omniop &lt;AI&gt;</title>');
  });

  it('is hidden from assistive technology without a title', () => {
    expect(markSvg({ stroke: '#000', accent: '#0a6' })).toContain('aria-hidden="true"');
  });
});

describe('appIconSvg', () => {
  it('places the dark-theme mark on an ink square, rounded by default', () => {
    const svg = appIconSvg();
    expect(svg).toContain(`fill="${BRAND.dark.background}"`);
    expect(svg).toContain(`fill="${BRAND.dark.accent}"`);
    expect(svg).toMatch(/<rect[^>]+rx="14.72"/);
  });

  it('can render square corners for platforms that apply their own mask', () => {
    expect(appIconSvg({ rounded: false })).not.toContain('rx=');
  });
});
