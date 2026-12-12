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

/** A tile of mid-grey noise: drawn with "overlay" it changes nothing on average, only dithers. */
function makeGrain(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  const tile = document.createElement('canvas');
  tile.width = 96;
  tile.height = 96;
  const t = tile.getContext('2d');
  if (!t) return null;
  const noise = t.createImageData(96, 96);
  for (let i = 0; i < noise.data.length; i += 4) {
    const v = 128 + (Math.random() - 0.5) * 5;
    noise.data[i] = v;
    noise.data[i + 1] = v;
    noise.data[i + 2] = v;
    noise.data[i + 3] = 255;
  }
  t.putImageData(noise, 0, 0);
  return ctx.createPattern(tile, 'repeat');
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
 * Satin in slow motion behind the whole home page: soft folds lit by a broad light and a narrow
 * mint sheen, a swell that follows the pointer, ripples where you click, and folds that flow
 * forward and dim a little as you scroll so the sections read clearly. It follows the light or
 * dark theme, runs at about 24 frames a second, pauses in a background tab, and is a still image
 * with reduced motion. Decorative.
 */
export function Satin({ className, ...rest }: { className?: string; 'data-satin-page'?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = canvas.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    let colours = palette();
    let W = 0;
    let H = 0;
    let dpr = 1;
    let grain: CanvasPattern | null = null;
    let gw = 0;
    let gh = 0;
    let off: HTMLCanvasElement | null = null;
    let octx: CanvasRenderingContext2D | null = null;
    let img: ImageData | null = null;
    let field = new Float32Array(0);
    const E = { x: 0.5, y: 0.45, k: 0.35 };
    const P = { x: -1, y: -1, at: 0 };
    /** Ripples from clicks: where, and when (in satin time). At most three at once. */
    const ripples: { x: number; y: number; t0: number }[] = [];
    let flow = 0;
    let lastY = window.scrollY;
    let alpha = 1;
    let t = 4;

    const build = () => {
      const r = cv.getBoundingClientRect();
      W = Math.max(1, Math.round(r.width));
      H = Math.max(1, Math.round(r.height));
      // Sharp on high-density screens, and about twice the earlier detail: a 200-cell field
      // stretched across a wide screen looked smudged and banded (KI-104).
      dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      gw = Math.round(Math.max(120, Math.min(420, W / 3.2)));
      gh = Math.max(2, Math.round((gw * H) / W));
      off = document.createElement('canvas');
      off.width = gw;
      off.height = gh;
      octx = off.getContext('2d');
      img = octx?.createImageData(gw, gh) ?? null;
      field = new Float32Array(gw * gh);
      grain = makeGrain(ctx);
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
      // Ripples: a ring that travels outwards and fades, like a drop on water.
      for (const r of ripples) {
        const age = time - r.t0;
        if (age < 0 || age > 3) continue;
        const front = age * gw * 0.32;
        const fade = Math.exp(-age * 1.1) * 0.9;
        const rx = r.x * gw;
        const ry = r.y * gh;
        const reach = front + gw * 0.12;
        const x0 = Math.max(0, Math.floor(rx - reach));
        const x1 = Math.min(gw - 1, Math.ceil(rx + reach));
        const y0 = Math.max(0, Math.floor(ry - reach));
        const y1 = Math.min(gh - 1, Math.ceil(ry + reach));
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            const dist = Math.hypot(x - rx, y - ry);
            const off = dist - front;
            if (Math.abs(off) > gw * 0.12) continue;
            const at = y * gw + x;
            field[at] =
              (field[at] ?? 0) + fade * Math.cos(off * 0.55) * Math.exp(-(off * off) / (gw * 1.2));
          }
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
      ctx.globalAlpha = 1;
      ctx.fillStyle = `rgb(${bg[0]} ${bg[1]} ${bg[2]})`;
      ctx.fillRect(0, 0, W, H);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.globalAlpha = alpha;
      ctx.drawImage(off, 0, 0, cv.width, cv.height);
      ctx.globalAlpha = 1;
      // A very fine grain at full resolution breaks up the steps between dark greens.
      if (grain) {
        ctx.globalCompositeOperation = 'overlay';
        ctx.fillStyle = grain;
        ctx.fillRect(0, 0, cv.width, cv.height);
        ctx.globalCompositeOperation = 'source-over';
      }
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
    const onDown = (event: PointerEvent) => {
      onMove(event);
      ripples.push({ x: P.x, y: P.y, t0: t + flow });
      if (ripples.length > 3) ripples.shift();
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });

    let frame = 0;
    let last = 0;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      // About 24 frames a second: smooth for slow folds, light on battery and on slower phones.
      if (document.hidden || now - last < 41) return;
      const dt = Math.min(0.05, (now - last) / 1000 || 0.033);
      last = now;
      t += dt;
      // Scrolling moves the folds forward and dims them, so the sections read clearly over it.
      const y = window.scrollY;
      flow += (y - lastY) * 0.0016;
      lastY = y;
      alpha = 1 - Math.min(1, y / Math.max(1, window.innerHeight)) * 0.45;
      const active = P.at > 0 && now - P.at < 6000 && P.y >= 0 && P.y <= 1;
      E.x += ((active ? P.x : 0.5 + Math.sin(t * 0.13) * 0.2) - E.x) * 0.035;
      E.y += ((active ? P.y : 0.42 + Math.cos(t * 0.11) * 0.15) - E.y) * 0.035;
      E.k += ((active ? 1 : 0.35) - E.k) * 0.04;
      paint(t + flow);
    };
    frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      themeWatch.disconnect();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
    };
  }, []);

  return (
    <div aria-hidden="true" className={className} {...rest}>
      <canvas ref={canvas} className="satin block size-full" />
    </div>
  );
}
