import type { z } from 'zod';

export type ApiResult<T> =
  | { ok: true; data: T }
  /** `body` is the whole error response, for routes that explain more (e.g. a cost estimate). */
  | { ok: false; status: number; code: string; body?: unknown };

/**
 * Calls the API through the same-site /api proxy. Never throws: failures come back with a
 * lower-case error code (our routes and Better Auth's spell codes differently).
 */
export async function apiRequest<T = unknown>(
  path: string,
  options: { method?: string; json?: unknown } = {},
  schema?: z.ZodType<T>,
): Promise<ApiResult<T>> {
  try {
    const response = await fetch(`/api${path}`, {
      method: options.method ?? 'GET',
      credentials: 'same-origin',
      ...(options.json === undefined
        ? {}
        : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(options.json) }),
    });
    const text = await response.text();
    const body: unknown = text ? JSON.parse(text) : null;
    if (!response.ok) {
      const record = (body ?? {}) as { code?: unknown; error?: { code?: unknown } };
      const code = record.error?.code ?? record.code ?? `http_${response.status}`;
      return { ok: false, status: response.status, code: String(code).toLowerCase(), body };
    }
    return { ok: true, data: schema ? schema.parse(body) : (body as T) };
  } catch {
    return { ok: false, status: 0, code: 'network_error' };
  }
}

/** The API's own plain-language explanation of a refusal (e.g. a reached limit), if it sent one. */
export function serverMessage(result: ApiResult<unknown>): string | null {
  if (result.ok) return null;
  const message = (result.body as { error?: { message?: unknown } } | undefined)?.error?.message;
  return typeof message === 'string' ? message : null;
}
