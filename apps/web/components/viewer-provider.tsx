'use client';

import { type MeResponse, ViewerResponse } from '@omniop/contracts';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { apiRequest } from '../lib/api';

export type ViewerState =
  | { status: 'loading' }
  | {
      status: 'ready';
      viewer: MeResponse | null;
      /** Omniop's service did not answer, so nobody is known to be signed in or out. */
      away?: boolean;
    };

/** How often to ask again while the service is away. */
const RETRY_MS = 15_000;

const RecheckContext = createContext<() => Promise<void>>(async () => {});

// Without a provider (e.g. a component rendered on its own), nobody is signed in.
export const ViewerContext = createContext<ViewerState>({ status: 'ready', viewer: null });

/** Asks once per page who is viewing and shares the answer (header menu, welcome prompt). */
export function ViewerProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ViewerState>({ status: 'loading' });
  // Marks the page as interactive (React has taken over), so browser tests wait for it instead
  // of typing into controls that hydration would reset.
  useEffect(() => {
    document.documentElement.dataset.hydrated = 'true';
  }, []);
  const mounted = useRef(true);
  const check = useCallback(async () => {
    const result = await apiRequest('/v1/viewer', {}, ViewerResponse);
    if (!mounted.current) return;
    if (result.ok) setState({ status: 'ready', viewer: result.data.viewer });
    else {
      // A refusal (4xx) is an answer; no answer or a 5xx means the service is away.
      const away = result.status === 0 || result.status >= 500;
      setState({ status: 'ready', viewer: null, ...(away ? { away } : {}) });
    }
  }, []);
  useEffect(() => {
    mounted.current = true;
    void check();
    return () => {
      mounted.current = false;
    };
  }, [check]);
  const away = state.status === 'ready' && state.away === true;
  useEffect(() => {
    if (!away) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void check();
    }, RETRY_MS);
    return () => clearInterval(timer);
  }, [away, check]);
  return (
    <RecheckContext.Provider value={check}>
      <ViewerContext.Provider value={state}>{children}</ViewerContext.Provider>
    </RecheckContext.Provider>
  );
}

export function useViewer(): ViewerState {
  return useContext(ViewerContext);
}

/** Asks again who is viewing (the notice's "Check again"). */
export function useRecheckViewer(): () => Promise<void> {
  return useContext(RecheckContext);
}
