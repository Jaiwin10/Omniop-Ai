'use client';

import { useEffect, useRef } from 'react';

type Rgb = [number, number, number];

/** A CSS colour (hex or rgb()) as numbers; unknown formats give the fallback. */
function toRgb(value: string, fallback: Rgb): Rgb {
  const v = value.trim();
  const hex = v.match(/^#([0-9a-f]{6})$/i)?.[1];
  if (hex) return [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as Rgb;
  const rgb = v.match(/rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  return fallback;
}

function palette() {
  const css = getComputedStyle(document.documentElement);
  const light = document.documentElement.dataset.theme === 'light';
  return {
    light,
    bg: toRgb(css.getPropertyValue('--o-bg'), light ? [247, 247, 245] : [10, 10, 11]),
    fg: toRgb(css.getPropertyValue('--o-text'), light ? [20, 20, 22] : [237, 237, 235]),
    accent: toRgb(css.getPropertyValue('--o-accent'), [61, 242, 169]),
  };
}

/**
 * Dark satin in slow motion behind the home page's first screen: a field of soft folds lit by a
 * broad light and a narrow mint sheen, with a gentle swell that follows the pointer. It follows
 * the light or dark theme, draws at low resolution, runs at most 30 frames a second, pauses
 * off screen or in a background tab, and is a still image with reduced motion. Decorative.
 */
export function Satin({ className }: { className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = canvas.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    let colours = palette();
    let W = 0;
    let H = 0;
    let gw = 0;
    let gh = 0;
    let off: HTMLCanvasElement | null = null;
    let octx: CanvasRenderingContext2D | null = null;
    let img: ImageData | null = null;
    let field = new Float32Array(0);
    const E = { x: 0.5, y: 0.45, k: 0.35 };
    const P = { x: -1, y: -1, at: 0 };

    const build = () => {
      const r = cv.getBoundingClientRect();
      W = Math.max(1, Math.round(r.width));
      H = Math.max(1, Math.round(r.height));
      cv.width = W;
      cv.height = H;
      gw = Math.round(Math.max(90, Math.min(220, W / 5)));
      gh = Math.max(2, Math.round((gw * H) / W));
      off = document.createElement('canvas');
      off.width = gw;
      off.height = gh;
      octx = off.getContext('2d');
      img = octx?.createImageData(gw, gh) ?? null;
      field = new Float32Array(gw * gh);
    };

    const paint = (time: number) => {
      if (!img || !octx || !off) return;
      const d = img.data;
      const ex = E.x * gw;
      const ey = E.y * gh;
      const sig = (gw * 0.2) ** 2;
      const bump = E.k * 1.5;
      const sc = 5.2 / gw;
      for (let y = 0; y < gh; y++) {
        const v = y * sc;
        for (let x = 0; x < gw; x++) {
          const u = x * sc;
          const dx = x - ex;
          const dy = y - ey;
          field[y * gw + x] =
            Math.sin(u * 1.05 + v * 0.42 + time * 0.21 + Math.sin(v * 0.85 - time * 0.16) * 1.4) *
              0.95 +
            Math.sin(v * 1.6 - u * 0.32 - time * 0.14) * 0.42 +
            Math.sin((u + v) * 0.58 + time * 0.1) * 0.32 +
            bump * Math.exp(-(dx * dx + dy * dy) / sig);
        }
      }
      const { bg, fg, accent, light } = colours;
      const sheen = (E.x - 0.5) * 1.1 + Math.sin(time * 0.18) * 0.45;
      const k = gw * 0.085;
      const foldStrength = light ? 0.07 : 0.1;
      const sheenStrength = light ? 0.22 : 0.34;
      for (let y = 0; y < gh; y++) {
        for (let x = 0; x < gw; x++) {
          const i = y * gw + x;
          const xl = x > 0 ? field[i - 1] : field[i];
          const xr = x < gw - 1 ? field[i + 1] : field[i];
          const yu = y > 0 ? field[i - gw] : field[i];
          const yd = y < gh - 1 ? field[i + gw] : field[i];
          const nx = ((xl ?? 0) - (xr ?? 0)) * k;
          const ny = ((yu ?? 0) - (yd ?? 0)) * k;
          const diffuse = (-nx * 0.55 - ny * 0.75) * 0.6;
          const band = Math.max(0, 1 - Math.abs(nx * 0.85 - ny * 0.45 - sheen) * 1.6);
          const sh = band ** 6 * sheenStrength + band ** 24 * sheenStrength * 0.6;
          const fx = x / gw - 0.5;
          const fy = y / gh - 0.42;
          const vig = Math.max(0.25, 1 - (fx * fx * 1.3 + fy * fy * 1.8) * 1.5);
          const o = i * 4;
          for (let c = 0; c < 3; c++) {
            const base = bg[c] ?? 0;
            const fold = ((fg[c] ?? 0) - base) * diffuse * foldStrength;
            const shine = ((accent[c] ?? 0) - base) * sh;
            d[o + c] = base + (fold + shine) * vig;
          }
          d[o + 3] = 255;
        }
      }
      octx.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(off, 0, 0, W, H);
    };

    build();
    paint(4);

    const themeWatch = new MutationObserver(() => {
      colours = palette();
      if (reduce) paint(4);
    });
    themeWatch.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    const onResize = () => {
      build();
      paint(4);
    };
    window.addEventListener('resize', onResize);
    if (reduce) {
      return () => {
        themeWatch.disconnect();
        window.removeEventListener('resize', onResize);
      };
    }

    const onMove = (event: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      P.x = (event.clientX - r.left) / r.width;
      P.y = (event.clientY - r.top) / r.height;
      P.at = performance.now();
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    let visible = true;
    const observer =
      typeof IntersectionObserver === 'function'
        ? new IntersectionObserver(([entry]) => {
            visible = entry?.isIntersecting ?? true;
          })
        : null;
    observer?.observe(cv);

    let frame = 0;
    let last = 0;
    let t = 4;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      if (!visible || document.hidden || now - last < 33) return;
      const dt = Math.min(0.05, (now - last) / 1000 || 0.033);
      last = now;
      t += dt;
      const active = P.at > 0 && now - P.at < 6000 && P.y >= 0 && P.y <= 1;
      E.x += ((active ? P.x : 0.5 + Math.sin(t * 0.13) * 0.2) - E.x) * 0.035;
      E.y += ((active ? P.y : 0.42 + Math.cos(t * 0.11) * 0.15) - E.y) * 0.035;
      E.k += ((active ? 1 : 0.35) - E.k) * 0.04;
      paint(t);
    };
    frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      themeWatch.disconnect();
      observer?.disconnect();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onMove);
    };
  }, []);

  return (
    <div aria-hidden="true" className={className}>
      <canvas ref={canvas} className="satin block size-full" />
    </div>
  );
}
