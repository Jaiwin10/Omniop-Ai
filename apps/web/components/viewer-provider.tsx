'use client';

import { type MeResponse, ViewerResponse } from '@omniop/contracts';
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';

export type ViewerState = { status: 'loading' } | { status: 'ready'; viewer: MeResponse | null };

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
  useEffect(() => {
    let active = true;
    void apiRequest('/v1/viewer', {}, ViewerResponse).then((result) => {
      if (active) setState({ status: 'ready', viewer: result.ok ? result.data.viewer : null });
    });
    return () => {
      active = false;
    };
  }, []);
  return <ViewerContext.Provider value={state}>{children}</ViewerContext.Provider>;
}

export function useViewer(): ViewerState {
  return useContext(ViewerContext);
}
