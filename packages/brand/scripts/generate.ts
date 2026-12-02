/**
 * Generates every Omniop brand asset from the geometry in `src/` (the single source of truth).
 * Run with `pnpm --filter @omniop/brand generate`. Output is committed; re-run after changing the mark.
 *
 * Font: fonts/HostGrotesk-Medium.woff, downloaded from Google Fonts (SIL Open Font License 1.1,
 * see fonts/OFL.txt). The wordmark is converted to outlines so the SVGs need no font installed.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { type Font, openSync } from 'fontkit';
import { appIconSvg, BRAND, buildIco, markShapes, markSvg } from '../src/index';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../..');
const assets = resolve(repo, 'docs/brand/assets');
const webApp = resolve(repo, 'apps/web/app');
const webIcons = resolve(repo, 'apps/web/public/icons');

function write(path: string, content: string | Uint8Array): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
  console.log(`wrote ${relative(repo, path)}`);
}

const num = (value: number) => Number(value.toFixed(2)).toString();
const TRACKING_EM = -0.045; // matches the in-app wordmark
const MARK_EM = 1.04; // mark height relative to the wordmark's font size
const GAP_EM = 0.36;

type Box = { minX: number; minY: number; maxX: number; maxY: number };
const union = (a: Box, b: Box): Box => ({
  minX: Math.min(a.minX, b.minX),
  minY: Math.min(a.minY, b.minY),
  maxX: Math.max(a.maxX, b.maxX),
  maxY: Math.max(a.maxY, b.maxY),
});

/** Outlines `text` in font units with y pointing down (SVG), applying kerning and tracking. */
function outline(font: Font, text: string): { d: string; box: Box } {
  const run = font.layout(text);
  const tracking = TRACKING_EM * font.unitsPerEm;
  let x = 0;
  let d = '';
  let box: Box | undefined;
  run.glyphs.forEach((glyph, index) => {
    const position = run.positions[index];
    if (!position) return;
    const path = glyph.path.scale(1, -1).translate(x + position.xOffset, -position.yOffset);
    d += path.toSVG();
    const b = path.bbox;
    const glyphBox = { minX: b.minX, minY: b.minY, maxX: b.maxX, maxY: b.maxY };
    box = box ? union(box, glyphBox) : glyphBox;
    x += position.xAdvance + tracking;
  });
  if (!box) throw new Error(`no glyphs for "${text}"`);
  return { d, box };
}

function wordmarkSvg(font: Font, fill: string): string {
  const { d, box } = outline(font, 'omniop');
  const pad = font.unitsPerEm * 0.02;
  const viewBox = [
    box.minX - pad,
    box.minY - pad,
    box.maxX - box.minX + 2 * pad,
    box.maxY - box.minY + 2 * pad,
  ];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox.map(num).join(' ')}" role="img"><title>Omniop</title><path d="${d}" fill="${fill}"/></svg>`;
}

/** Mark + wordmark, the mark centred on the lowercase x-height. */
function lockupSvg(font: Font, colours: { text: string; stroke: string; accent: string }): string {
  const { d, box } = outline(font, 'omniop');
  const em = font.unitsPerEm;
  const markSize = MARK_EM * em;
  const markTop = -font.xHeight / 2 - markSize / 2;
  const textX = markSize + GAP_EM * em;
  const markBox: Box = { minX: 0, minY: markTop, maxX: markSize, maxY: markTop + markSize };
  const all = union(markBox, { ...box, minX: box.minX + textX, maxX: box.maxX + textX });
  const pad = em * 0.04;
  const viewBox = [
    all.minX - pad,
    all.minY - pad,
    all.maxX - all.minX + 2 * pad,
    all.maxY - all.minY + 2 * pad,
  ];
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox.map(num).join(' ')}" role="img"><title>Omniop</title>` +
    `<g transform="translate(0 ${num(markTop)}) scale(${num(markSize / 64)})">${markShapes('mark', colours.stroke, colours.accent)}</g>` +
    `<path transform="translate(${num(textX)} 0)" d="${d}" fill="${colours.text}"/></svg>`
  );
}

async function rasterize(svg: string, size: number): Promise<Uint8Array> {
  const page = await browserPage();
  await page.setViewportSize({ width: size, height: size });
  const sized = svg.replace('<svg ', `<svg width="${size}" height="${size}" `);
  await page.setContent(
    `<!doctype html><html><body style="margin:0;background:transparent">${sized}</body></html>`,
  );
  return page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}

let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
let page: Awaited<ReturnType<NonNullable<typeof browser>['newPage']>> | undefined;
async function browserPage() {
  browser ??= await chromium.launch();
  page ??= await browser.newPage({ deviceScaleFactor: 1 });
  return page;
}

async function main(): Promise<void> {
  const font = openSync(resolve(here, '../fonts/HostGrotesk-Medium.woff')) as Font;
  const dark = {
    text: BRAND.dark.foreground,
    stroke: BRAND.dark.foreground,
    accent: BRAND.dark.accent,
  };
  const light = {
    text: BRAND.light.foreground,
    stroke: BRAND.light.foreground,
    accent: BRAND.light.accent,
  };

  // Vector assets for documents, decks and partners.
  write(`${assets}/omniop-mark-dark.svg`, markSvg({ ...dark, title: 'Omniop' }));
  write(`${assets}/omniop-mark-light.svg`, markSvg({ ...light, title: 'Omniop' }));
  write(
    `${assets}/omniop-mark-mono.svg`,
    markSvg({ stroke: 'currentColor', accent: 'currentColor', title: 'Omniop' }),
  );
  write(`${assets}/omniop-glyph-dark.svg`, markSvg({ variant: 'glyph', ...dark, title: 'Omniop' }));
  write(
    `${assets}/omniop-glyph-light.svg`,
    markSvg({ variant: 'glyph', ...light, title: 'Omniop' }),
  );
  write(`${assets}/omniop-wordmark-dark.svg`, wordmarkSvg(font, dark.text));
  write(`${assets}/omniop-wordmark-light.svg`, wordmarkSvg(font, light.text));
  write(`${assets}/omniop-lockup-dark.svg`, lockupSvg(font, dark));
  write(`${assets}/omniop-lockup-light.svg`, lockupSvg(font, light));
  write(`${assets}/omniop-app-icon.svg`, appIconSvg());
  write(`${assets}/omniop-app-icon-square.svg`, appIconSvg({ rounded: false }));

  // Raster app icons. The glyph is used at 32px and below so the mark survives tiny sizes.
  for (const size of [1024, 512, 192]) {
    write(`${assets}/omniop-app-icon-${size}.png`, await rasterize(appIconSvg(), size));
  }
  write(`${webIcons}/icon-192.png`, await rasterize(appIconSvg(), 192));
  write(`${webIcons}/icon-512.png`, await rasterize(appIconSvg(), 512));
  write(`${webApp}/apple-icon.png`, await rasterize(appIconSvg({ rounded: false }), 180));
  write(`${webApp}/icon.svg`, appIconSvg({ variant: 'glyph' }));
  const favicons = [];
  for (const size of [16, 32]) {
    favicons.push({ size, png: await rasterize(appIconSvg({ variant: 'glyph' }), size) }); // one page: sequential
  }
  write(`${webApp}/favicon.ico`, buildIco(favicons));
  write(`${assets}/omniop-favicon-32.png`, await rasterize(appIconSvg({ variant: 'glyph' }), 32));

  await browser?.close();
}

await main();
