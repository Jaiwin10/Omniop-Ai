import { type CheckResult, ReadinessResponse } from '@omniop/contracts';

export type SystemStatus = {
  api: 'ready' | 'degraded' | 'unreachable';
  checks: Record<string, CheckResult>;
};

const UNREACHABLE: SystemStatus = { api: 'unreachable', checks: {} };

/**
 * Asks the API whether it is ready. Never throws: network errors, timeouts and unexpected
 * bodies all resolve to `unreachable`, so the page renders whatever the API's state.
 */
export async function getSystemStatus(
  fetchImpl: typeof fetch,
  apiBaseUrl: string,
  timeoutMs = 3000,
): Promise<SystemStatus> {
  try {
    const response = await fetchImpl(new URL('/v1/health/ready', apiBaseUrl), {
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    });
    const parsed = ReadinessResponse.safeParse(await response.json());
    if (!parsed.success) return UNREACHABLE;
    const ready = response.ok && parsed.data.status === 'ready';
    return { api: ready ? 'ready' : 'degraded', checks: parsed.data.checks };
  } catch {
    return UNREACHABLE;
  }
}
