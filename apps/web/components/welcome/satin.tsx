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

/** The fallback where WebGL is unavailable: the field on a small grid, stretched (KI-104). */
function start2d(cv: HTMLCanvasElement, ctx: CanvasRenderingContext2D): () => void {
  cv.dataset.painted = '2d';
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
    // The fallback runs where there is no graphics chip (the slowest machines), so it stays
    // light: the grain hides most of the softness.
    gw = Math.round(Math.max(100, Math.min(240, W / 5)));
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
        // On the outermost cells the slope of the neighbouring cell carries on. Comparing a cell
        // with itself there halved the slope and drew a bright seam along the page's edges.
        const cx = i - x + Math.min(gw - 2, Math.max(1, x));
        const cy = Math.min(gh - 2, Math.max(1, y)) * gw + x;
        const nx = ((field[cx - 1] ?? 0) - (field[cx + 1] ?? 0)) * k;
        const ny = ((field[cy - gw] ?? 0) - (field[cy + gw] ?? 0)) * k;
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
}

const VERTEX = `attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

/**
 * The satin as a fragment shader: the same folds, light and mint sheen as the fallback, but worked
 * out for every pixel on the GPU, so it stays sharp on large and high-density screens, moves
 * smoothly and has no steps between dark greens (a little dither).
 */
const FRAGMENT = `
precision highp float;
uniform vec2 uSize;
uniform float uTime;
uniform vec3 uE;
uniform vec4 uRipples[3];
uniform vec3 uBg;
uniform vec3 uFg;
uniform vec3 uAccent;
uniform float uFold;
uniform float uSheenStrength;
uniform float uSheen;
uniform float uAlpha;

float field(vec2 q) {
  float u = q.x * 5.2;
  float v = q.y * 5.2;
  float t = uTime;
  float f = sin(u * 1.05 + v * 0.42 + t * 0.21 + sin(v * 0.85 - t * 0.16) * 1.4) * 0.95
    + sin(v * 1.6 - u * 0.32 - t * 0.14) * 0.42
    + sin((u + v) * 0.58 + t * 0.1) * 0.32;
  vec2 e = vec2(uE.x, uE.y * uSize.y / uSize.x);
  vec2 d = q - e;
  f += uE.z * 1.5 * exp(-dot(d, d) / 0.04);
  for (int i = 0; i < 3; i++) {
    vec4 r = uRipples[i];
    float age = t - r.z;
    if (r.w < 0.5 || age < 0.0 || age > 3.0) continue;
    float off = (distance(q, vec2(r.x, r.y * uSize.y / uSize.x)) - age * 0.32) * 200.0;
    // Gentle and wide: at full sharpness the fallback's strength turned into hard grey rings.
    f += exp(-age * 1.3) * 0.16 * cos(off * 0.32) * exp(-(off * off) / 500.0);
  }
  return f;
}

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  vec2 px = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y);
  vec2 q = px / uSize.x;
  float h = 1.5 / uSize.x;
  float nx = -(field(q + vec2(h, 0.0)) - field(q - vec2(h, 0.0))) / (2.0 * h) * 0.17;
  float ny = -(field(q + vec2(0.0, h)) - field(q - vec2(0.0, h))) / (2.0 * h) * 0.17;
  float diffuse = (-nx * 0.55 - ny * 0.75) * 0.6;
  float band = max(0.0, 1.0 - abs(nx * 0.85 - ny * 0.45 - uSheen) * 1.6);
  float sh = pow(band, 6.0) * uSheenStrength + pow(band, 24.0) * uSheenStrength * 0.6;
  vec2 f = vec2(px.x / uSize.x - 0.5, px.y / uSize.y - 0.42);
  float vig = max(0.25, 1.0 - (f.x * f.x * 1.3 + f.y * f.y * 1.8) * 1.5);
  vec3 colour = uBg + ((uFg - uBg) * diffuse * uFold + (uAccent - uBg) * sh) * vig;
  colour = mix(uBg, colour, uAlpha);
  colour += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(colour, 1.0);
}`;

/** Draws the satin with WebGL; returns its cleanup, or null where WebGL is unavailable. */
function startGl(cv: HTMLCanvasElement): (() => void) | null {
  // The canvas keeps its context for its whole life (React may start this effect twice), so it
  // is never thrown away here.
  // Only on a real graphics chip: without one (software rendering, as on CI machines and some
  // older computers) a full-screen shader would slow the whole page, so the light 2D grid draws.
  const gl = cv.getContext('webgl', {
    antialias: false,
    alpha: false,
    preserveDrawingBuffer: false,
    failIfMajorPerformanceCaveat: true,
  });
  if (!gl || gl.isContextLost()) return null;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer)) return null;
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
  };
  const vs = compile(gl.VERTEX_SHADER, VERTEX);
  const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (!vs || !fs || !program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  // biome-ignore lint/correctness/useHookAtTopLevel: WebGL's useProgram, not a React hook.
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  const u = (name: string) => gl.getUniformLocation(program, name);
  const U = {
    size: u('uSize'),
    time: u('uTime'),
    e: u('uE'),
    ripples: u('uRipples'),
    bg: u('uBg'),
    fg: u('uFg'),
    accent: u('uAccent'),
    fold: u('uFold'),
    sheenStrength: u('uSheenStrength'),
    sheen: u('uSheen'),
    alpha: u('uAlpha'),
  };

  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  let colours = palette();
  const E = { x: 0.5, y: 0.45, k: 0.35 };
  const P = { x: -1, y: -1, at: 0 };
  const ripples: { x: number; y: number; t0: number }[] = [];
  let flow = 0;
  let lastY = window.scrollY;
  let alpha = 1;
  let t = 4;
  /** Drops (1 → 0.7 → 0.5) if frames keep taking too long, so a slow graphics chip stays smooth. */
  let quality = 1;
  let slowFrames = 0;

  const size = () => {
    const r = cv.getBoundingClientRect();
    // Device pixels up to 2x, kept under about 4.5 million so large screens stay smooth.
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const scale = Math.min(dpr, Math.sqrt(4_500_000 / Math.max(1, r.width * r.height))) * quality;
    cv.width = Math.max(1, Math.round(r.width * scale));
    cv.height = Math.max(1, Math.round(r.height * scale));
    gl.viewport(0, 0, cv.width, cv.height);
  };
  const rgb = (c: Rgb) => [c[0] / 255, c[1] / 255, c[2] / 255] as const;
  const draw = (time: number) => {
    const { bg, fg, accent, light } = colours;
    gl.uniform2f(U.size, cv.width, cv.height);
    gl.uniform1f(U.time, time);
    gl.uniform3f(U.e, E.x, E.y, E.k);
    const r = new Float32Array(12);
    for (const [i, ripple] of ripples.entries()) r.set([ripple.x, ripple.y, ripple.t0, 1], i * 4);
    gl.uniform4fv(U.ripples, r);
    gl.uniform3f(U.bg, ...rgb(bg));
    gl.uniform3f(U.fg, ...rgb(fg));
    gl.uniform3f(U.accent, ...rgb(accent));
    gl.uniform1f(U.fold, light ? 0.07 : 0.1);
    gl.uniform1f(U.sheenStrength, light ? 0.22 : 0.34);
    gl.uniform1f(U.sheen, (E.x - 0.5) * 1.1 + Math.sin(time * 0.18) * 0.45);
    gl.uniform1f(U.alpha, alpha);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  size();
  draw(4);
  cv.dataset.painted = 'gl';

  const themeWatch = new MutationObserver(() => {
    colours = palette();
    if (reduce) draw(4);
  });
  themeWatch.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  const onResize = () => {
    size();
    draw(t + flow);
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
    // Up to 60 frames a second on the GPU; nothing in a background tab.
    if (document.hidden) return;
    const spent = now - last;
    const dt = Math.min(0.05, spent / 1000 || 0.016);
    last = now;
    t += dt;
    if (spent > 28 && spent < 1000) slowFrames += 1;
    else slowFrames = Math.max(0, slowFrames - 1);
    if (slowFrames > 30 && quality > 0.5) {
      quality = quality > 0.7 ? 0.7 : 0.5;
      slowFrames = 0;
      size();
    }
    const y = window.scrollY;
    flow += (y - lastY) * 0.0016;
    lastY = y;
    alpha = 1 - Math.min(1, y / Math.max(1, window.innerHeight)) * 0.45;
    const active = P.at > 0 && now - P.at < 6000 && P.y >= 0 && P.y <= 1;
    const ease = 1 - (1 - 0.035) ** (dt * 24);
    E.x += ((active ? P.x : 0.5 + Math.sin(t * 0.13) * 0.2) - E.x) * ease;
    E.y += ((active ? P.y : 0.42 + Math.cos(t * 0.11) * 0.15) - E.y) * ease;
    E.k += ((active ? 1 : 0.35) - E.k) * (1 - (1 - 0.04) ** (dt * 24));
    draw(t + flow);
  };
  frame = requestAnimationFrame(loop);

  return () => {
    cancelAnimationFrame(frame);
    themeWatch.disconnect();
    window.removeEventListener('resize', onResize);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerdown', onDown);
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
    if (!cv) return;
    // The GPU draws every pixel at full sharpness; the 2D grid is only a fallback (KI-104).
    const stopGl = startGl(cv);
    if (stopGl) return stopGl;
    // A canvas that already holds a WebGL context (it opened, but a shader failed, as in some
    // Firefox set-ups) can never give a 2D one, so the fallback draws on a fresh canvas.
    let target = cv;
    let ctx = cv.getContext('2d');
    if (!ctx) {
      target = document.createElement('canvas');
      target.className = cv.className;
      cv.replaceWith(target);
      ctx = target.getContext('2d');
    }
    if (!ctx) return;
    const stop2d = start2d(target, ctx);
    return () => {
      stop2d();
      if (target !== cv) target.replaceWith(cv);
    };
  }, []);

  return (
    <div aria-hidden="true" className={className} {...rest}>
      <canvas ref={canvas} className="satin block size-full" />
    </div>
  );
}
