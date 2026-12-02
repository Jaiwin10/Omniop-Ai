import { vi } from 'vitest';

export type StubRoute = { status: number; body?: unknown };
export type StubCall = { method: string; path: string; body: unknown };

/** Replaces fetch with canned answers keyed by "METHOD /path", recording every call. */
export function stubFetch(routes: Record<string, StubRoute>) {
  const calls: StubCall[] = [];
  const mock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const method = (init?.method ?? 'GET').toUpperCase();
    const path = String(input);
    calls.push({ method, path, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const route = routes[`${method} ${path}`] ?? {
      status: 404,
      body: { error: { code: 'not_found', message: 'Not found', requestId: 'test' } },
    };
    return new Response(route.body === undefined ? null : JSON.stringify(route.body), {
      status: route.status,
    });
  });
  vi.stubGlobal('fetch', mock);
  return { mock, calls };
}
