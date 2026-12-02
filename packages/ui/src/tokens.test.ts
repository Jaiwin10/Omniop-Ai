import { readFileSync } from 'node:fs';
import { BRAND } from '@omniop/brand';
import { describe, expect, it } from 'vitest';
import { contrastRatio, relativeLuminance } from './contrast';
import { type ThemeName, tokens } from './tokens';

const AA_TEXT = 4.5;
const AA_NON_TEXT = 3;

describe.each(['dark', 'light'] as ThemeName[])('%s theme contrast', (theme) => {
  const t = tokens[theme];
  for (const background of ['bg', 'surface'] as const) {
    it(`text, muted text and coloured text are AA on ${background}`, () => {
      for (const foreground of [
        'text',
        'textMuted',
        'accentText',
        'successText',
        'warningText',
        'dangerText',
        'infoText',
      ] as const) {
        expect
          .soft(contrastRatio(t[foreground], t[background]), `${foreground} on ${background}`)
          .toBeGreaterThanOrEqual(AA_TEXT);
      }
    });
  }

  it('text on the accent fill is AA', () => {
    expect(contrastRatio(t.onAccent, t.accent)).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it('a selected control sits lighter than its track, with AA text', () => {
    expect(relativeLuminance(t.selected)).toBeGreaterThan(relativeLuminance(t.surfaceRaised));
    expect(contrastRatio(t.text, t.selected)).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it('focus ring, control borders and faint text reach 3:1', () => {
    expect(contrastRatio(t.focus, t.bg)).toBeGreaterThanOrEqual(AA_NON_TEXT);
    expect(contrastRatio(t.focus, t.surface)).toBeGreaterThanOrEqual(AA_NON_TEXT);
    expect(contrastRatio(t.lineStrong, t.bg)).toBeGreaterThanOrEqual(AA_NON_TEXT);
    expect(contrastRatio(t.textFaint, t.bg)).toBeGreaterThanOrEqual(AA_NON_TEXT);
  });

  it('agrees with the brand palette', () => {
    expect(t.bg).toBe(BRAND[theme].background);
    expect(t.surface).toBe(BRAND[theme].surface);
    expect(t.text).toBe(BRAND[theme].foreground);
    expect(t.accent).toBe(BRAND[theme].accent);
    expect(t.accentText).toBe(BRAND[theme].accentText);
  });
});

describe('tokens.css parity', () => {
  const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');
  const block = (selector: string) => {
    const start = css.indexOf(selector);
    if (start < 0) throw new Error(`missing ${selector}`);
    return css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
  };
  const colours = (body: string) =>
    Object.fromEntries(
      [...body.matchAll(/--o-([a-z-]+):\s*(#[0-9A-Fa-f]{3,8})\s*;/g)].map((m) => [
        m[1],
        m[2]?.toLowerCase(),
      ]),
    );
  const kebab = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

  it.each([
    ['dark', ':root'],
    ['light', '[data-theme="light"]'],
  ] as [ThemeName, string][])(
    '%s colours in CSS match the TypeScript tokens (hex case-insensitive)',
    (theme, selector) => {
      const fromCss = colours(block(selector));
      const fromTs = Object.fromEntries(
        Object.entries(tokens[theme]).map(([k, v]) => [kebab(k), v.toLowerCase()]),
      );
      expect(fromCss).toEqual(fromTs);
    },
  );
});
