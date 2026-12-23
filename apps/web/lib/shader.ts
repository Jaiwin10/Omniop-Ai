/** Shared by the full-screen backgrounds: the home page's satin and the glow on every other page. */
export type Rgb = [number, number, number];

/** A CSS colour (hex or rgb()) as numbers; unknown formats give the fallback. */
function toRgb(value: string, fallback: Rgb): Rgb {
  const v = value.trim();
  const hex = v.match(/^#([0-9a-f]{6})$/i)?.[1];
  if (hex) return [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as Rgb;
  const rgb = v.match(/rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  return fallback;
}

export function palette() {
  const css = getComputedStyle(document.documentElement);
  const light = document.documentElement.dataset.theme === 'light';
  return {
    light,
    bg: toRgb(css.getPropertyValue('--o-bg'), light ? [247, 247, 245] : [10, 10, 11]),
    fg: toRgb(css.getPropertyValue('--o-text'), light ? [20, 20, 22] : [237, 237, 235]),
    accent: toRgb(css.getPropertyValue('--o-accent'), [61, 242, 169]),
  };
}

/** A colour as the 0–1 numbers a shader takes. */
export const rgb01 = (c: Rgb) => [c[0] / 255, c[1] / 255, c[2] / 255] as const;

const VERTEX = `attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

/**
 * A canvas that one fragment shader fills, ready to draw, or null where that is not possible.
 * Only on a real graphics chip: without one (software rendering, as on CI machines and some older
 * computers) a full-screen shader would slow the whole page. The canvas keeps its context for its
 * whole life (React may start an effect twice), so it is never thrown away here.
 */
export function openShader<const Name extends string>(
  cv: HTMLCanvasElement,
  fragment: string,
  uniforms: readonly Name[],
): { gl: WebGLRenderingContext; at: Record<Name, WebGLUniformLocation | null> } | null {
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
  const fs = compile(gl.FRAGMENT_SHADER, fragment);
  const program = gl.createProgram();
  if (!vs || !fs || !program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  // biome-ignore lint/correctness/useHookAtTopLevel: WebGL's useProgram, not a React hook.
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(p);
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  const at = Object.fromEntries(
    uniforms.map((name) => [name, gl.getUniformLocation(program, name)]),
  ) as Record<Name, WebGLUniformLocation | null>;
  return { gl, at };
}
