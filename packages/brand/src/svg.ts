import { focusGeometry, type MarkVariant } from './geometry';
import { BRAND } from './palette';

const num = (value: number) => Number(value.toFixed(3)).toString();
const escapeXml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The mark's shapes, without the surrounding <svg>, for embedding in other artwork. */
export function markShapes(variant: MarkVariant, stroke: string, accent: string): string {
  const { circles, strokeWidth, dot } = focusGeometry(variant);
  const rings = circles
    .map(
      (c) =>
        `<circle cx="${num(c.cx)}" cy="${num(c.cy)}" r="${num(c.r)}" fill="none" stroke="${stroke}" stroke-width="${num(strokeWidth)}"/>`,
    )
    .join('');
  return `${rings}<circle cx="${num(dot.cx)}" cy="${num(dot.cy)}" r="${num(dot.r)}" fill="${accent}"/>`;
}

export type MarkSvgOptions = {
  variant?: MarkVariant;
  stroke: string;
  accent: string;
  title?: string;
};

export function markSvg({ variant = 'mark', stroke, accent, title }: MarkSvgOptions): string {
  const a11y = title ? `role="img"><title>${escapeXml(title)}</title>` : 'aria-hidden="true">';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" ${a11y}${markShapes(variant, stroke, accent)}</svg>`;
}

/** App icon: the dark-theme mark at 66% on an ink square (rounded unless the platform masks it). */
export function appIconSvg({
  variant = 'mark',
  rounded = true,
}: {
  variant?: MarkVariant;
  rounded?: boolean;
} = {}): string {
  const scale = 0.66;
  const offset = num((64 - 64 * scale) / 2);
  const corner = rounded ? ' rx="14.72"' : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64"${corner} fill="${BRAND.dark.background}"/><g transform="translate(${offset} ${offset}) scale(${scale})">${markShapes(variant, BRAND.dark.foreground, BRAND.dark.accent)}</g></svg>`;
}
