import { MeResponse } from '@omniop/contracts';
import { cookies } from 'next/headers';

import { apiBaseUrl } from './api-base';

const API = apiBaseUrl();

/**
 * The API could not say who is asking (it is away, or its database is). Not the same as being
 * signed out: sending a signed-in person to the sign-in page then would look like lost access.
 */
export class ServiceAwayError extends Error {
  constructor() {
    super('Omniop could not check who is signed in.');
    this.name = 'ServiceAwayError';
  }
}

/**
 * The signed-in person for a server-rendered page, or null when nobody is signed in. Throws
 * ServiceAwayError when the API cannot tell; the page's error screen then offers to try again.
 */
export async function getViewer(): Promise<MeResponse | null> {
  const cookie = (await cookies()).toString();
  if (!cookie) return null;
  let response: Response;
  try {
    response = await fetch(new URL('/v1/me', API), {
      headers: { cookie },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    throw new ServiceAwayError();
  }
  if (response.status >= 500) throw new ServiceAwayError();
  if (!response.ok) return null;
  const parsed = MeResponse.safeParse(await response.json().catch(() => null));
  return parsed.success ? parsed.data : null;
}

/** As getViewer, for pages that work without knowing (sign-in): an unreachable API counts as nobody. */
export async function getViewerIfKnown(): Promise<MeResponse | null> {
  try {
    return await getViewer();
  } catch (error) {
    if (error instanceof ServiceAwayError) return null;
    throw error;
  }
}
