'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { openShader, palette, rgb01 } from '../lib/shader';

/**
 * How strong the glow may get anywhere. Text sits straight on it, so these are the most that keep
 * the faintest text at WCAG AA (4.5:1) in the places it is used (glow.test.ts).
 */
export const GLOW_MAX = { dark: 0.15, light: 0.08 } as const;

/**
 * The page colour with a soft mint light in it: three wide pools that drift slowly, one that
 * follows the pointer, and a gentle ring where you press. Everything is one picture, so no part of
 * the background can come out a different shade from the rest (KI-123).
 */
const FRAGMENT = `
precision highp float;
uniform vec2 uSize;
uniform float uTime;
uniform vec3 uPointer;
uniform vec3 uPress;
uniform float uScroll;
uniform vec3 uBg;
uniform vec3 uAccent;
uniform float uMax;

float pool(vec2 p, vec2 at, vec2 reach) {
  vec2 d = (p - at) / reach;
  return exp(-dot(d, d));
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  vec2 p = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y) / uSize;
  float wide = uSize.x / uSize.y;
  float t = uTime;
  // A floor of light everywhere, so no corner is plain black.
  float g = 0.05;
  g += 0.95 * pool(p, vec2(0.52 + 0.16 * sin(t * 0.11), -0.04 + 0.06 * cos(t * 0.13) - uScroll * 0.10), vec2(0.52, 0.42));
  g += 0.80 * pool(p, vec2(1.02 + 0.05 * sin(t * 0.09), 0.62 + 0.14 * cos(t * 0.10) - uScroll * 0.16), vec2(0.40, 0.42));
  g += 0.70 * pool(p, vec2(-0.02 + 0.06 * cos(t * 0.08), 0.88 + 0.10 * sin(t * 0.12) + uScroll * 0.08), vec2(0.42, 0.40));
  vec2 near = (p - uPointer.xy) * vec2(wide, 1.0);
  g += uPointer.z * 1.60 * exp(-dot(near, near) / 0.06);
  float age = uPress.z;
  if (age < 2.0) {
    float ring = length((p - uPress.xy) * vec2(wide, 1.0)) - age * 0.55;
    g += 1.30 * exp(-age * 2.0) * exp(-(ring * ring) / 0.006);
  }
  // Eases towards the limit instead of cutting off, so bright places stay smooth.
  float light = uMax * (1.0 - exp(-g * 1.35));
  vec3 colour = mix(uBg, uAccent, light);
  // Keeps the light mint: mixed into near-black, the accent's red would turn it grey.
  colour.r = mix(colour.r, min(colour.r, uBg.r), 0.8);
  // Less than one step of noise hides the steps between dark greens.
  colour += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(colour, 1.0);
}`;

const UNIFORMS = [
  'uSize',
  'uTime',
  'uPointer',
  'uPress',
  'uScroll',
  'uBg',
  'uAccent',
  'uMax',
] as const;

/** Draws the glow; returns its cleanup, or null without a graphics chip (the CSS glow stays). */
function start(cv: HTMLCanvasElement): (() => void) | null {
  const shader = openShader(cv, FRAGMENT, UNIFORMS);
  if (!shader) return null;
  const { gl, at } = shader;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  let colours = palette();
  let t = 12;
  const pointer = { x: 0.5, y: 0.3, k: 0 };
  const aim = { x: 0.5, y: 0.3, at: -Infinity };
  const press = { x: 0, y: 0, age: 9 };
  let scroll = 0;

  const draw = () => {
    gl.uniform2f(at.uSize, cv.width, cv.height);
    gl.uniform1f(at.uTime, t);
    gl.uniform3f(at.uPointer, pointer.x, pointer.y, pointer.k);
    gl.uniform3f(at.uPress, press.x, press.y, press.age);
    gl.uniform1f(at.uScroll, scroll);
    gl.uniform3f(at.uBg, ...rgb01(colours.bg));
    gl.uniform3f(at.uAccent, ...rgb01(colours.accent));
    gl.uniform1f(at.uMax, colours.light ? GLOW_MAX.light : GLOW_MAX.dark);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const size = () => {
    // Soft light needs no extra sharpness: one dot per CSS pixel, under about two million.
    const { innerWidth: w, innerHeight: h } = window;
    const scale = Math.min(1, Math.sqrt(2_000_000 / Math.max(1, w * h)));
    cv.width = Math.max(1, Math.round(w * scale));
    cv.height = Math.max(1, Math.round(h * scale));
    gl.viewport(0, 0, cv.width, cv.height);
    draw();
  };
  size();
  cv.dataset.painted = 'gl';

  const stop = new AbortController();
  const on = { passive: true, signal: stop.signal } as const;
  const themeWatch = new MutationObserver(() => {
    colours = palette();
    draw();
  });
  themeWatch.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  window.addEventListener('resize', size, on);

  let frame = 0;
  // The browser can take the graphics chip away: hide the canvas, and the CSS glow shows again.
  cv.addEventListener(
    'webglcontextlost',
    () => {
      cancelAnimationFrame(frame);
      cv.hidden = true;
    },
    on,
  );

  if (!reduce) {
    const follow = (event: PointerEvent) => {
      aim.x = event.clientX / window.innerWidth;
      aim.y = event.clientY / window.innerHeight;
      aim.at = performance.now();
    };
    window.addEventListener('pointermove', follow, on);
    window.addEventListener(
      'pointerdown',
      (event) => {
        follow(event);
        Object.assign(press, { x: aim.x, y: aim.y, age: 0 });
      },
      on,
    );
    let last = 0;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      // About 30 frames a second is smooth for light this soft, and easy on the battery.
      if (document.hidden || now - last < 32) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      t += dt;
      press.age += dt;
      const active = now - aim.at < 5000;
      const ease = 1 - Math.exp(-dt * 5);
      pointer.x += (aim.x - pointer.x) * ease;
      pointer.y += (aim.y - pointer.y) * ease;
      pointer.k += ((active ? 1 : 0) - pointer.k) * (1 - Math.exp(-dt * 2.5));
      scroll += (Math.min(3, window.scrollY / window.innerHeight) - scroll) * ease;
      draw();
    };
    frame = requestAnimationFrame(loop);
  }

  return () => {
    cancelAnimationFrame(frame);
    stop.abort();
    themeWatch.disconnect();
  };
}

/** The mint light behind every page. The home page has its own satin instead. Decorative. */
export function Glow() {
  const home = usePathname() === '/';
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = canvas.current;
    if (home || !cv) return;
    return start(cv) ?? undefined;
  }, [home]);
  if (home) return null;
  return (
    <div aria-hidden="true" className="glow">
      <canvas ref={canvas} className="block size-full" />
    </div>
  );
}
