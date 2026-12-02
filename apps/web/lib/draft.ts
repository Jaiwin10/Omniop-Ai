import { useCallback, useEffect, useState } from 'react';
import { readStorage, writeStorage } from './storage';

/**
 * Text that survives a refresh: saved to this device as you type and restored on the next visit.
 * Works in memory when storage is unavailable.
 */
/** Where the welcome prompt's unsent text lives on this device. */
export const WELCOME_DRAFT_KEY = 'omniop-draft';

export function useDraft(key: string): [string, (value: string) => void] {
  const [value, setValue] = useState('');

  useEffect(() => {
    const saved = readStorage(key);
    if (saved) setValue(saved);
  }, [key]);

  const update = useCallback(
    (next: string) => {
      setValue(next);
      writeStorage(key, next);
    },
    [key],
  );

  return [value, update];
}
