import { DraftResponse } from '@omniop/contracts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from './api';
import { readStorage, writeStorage } from './storage';

/** Where the welcome prompt's unsent text lives (device storage and workspace draft key). */
export const WELCOME_DRAFT_KEY = 'omniop-draft';
const SAVE_DELAY_MS = 600;

/**
 * Unsent text that survives a refresh. Signed out, it lives on this device (in memory when storage
 * is blocked). Signed in, it lives in the person's workspace: a device copy is moved there once,
 * edits are saved after a short pause, and nothing is left on the device.
 */
export function useDraft(
  key: string,
  options: { signedIn?: boolean } = {},
): [string, (value: string) => void] {
  const signedIn = options.signedIn ?? false;
  const path = `/v1/drafts/${key}`;
  const [value, setValue] = useState('');
  const pending = useRef<{ timer: number; text: string } | null>(null);
  /** Set once the person types: a draft that arrives later must not overwrite their words. */
  const edited = useRef(false);

  useEffect(() => {
    let active = true;
    const local = readStorage(key) ?? '';
    if (!signedIn) {
      if (local) setValue(local);
    } else {
      void apiRequest(path, {}, DraftResponse).then(async (result) => {
        if (!active || edited.current) return;
        if (!result.ok) {
          // The workspace is unreachable: keep showing the device copy rather than nothing.
          if (local) setValue(local);
          return;
        }
        if (result.data.text === '' && local) {
          setValue(local);
          const moved = await apiRequest(path, { method: 'PUT', json: { text: local } });
          if (moved.ok) writeStorage(key, '');
          return;
        }
        setValue(result.data.text);
        if (local) writeStorage(key, '');
      });
    }
    return () => {
      active = false;
    };
  }, [key, path, signedIn]);

  // A pending edit is sent when the page goes away, so a quick reload loses nothing.
  useEffect(() => {
    if (!signedIn) return;
    const flush = () => {
      const edit = pending.current;
      if (!edit) return;
      window.clearTimeout(edit.timer);
      pending.current = null;
      void fetch(`/api${path}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text: edit.text }),
        credentials: 'same-origin',
        keepalive: true,
      }).catch(() => {});
    };
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [path, signedIn]);

  const update = useCallback(
    (next: string) => {
      edited.current = true;
      setValue(next);
      if (!signedIn) {
        writeStorage(key, next);
        return;
      }
      if (pending.current) window.clearTimeout(pending.current.timer);
      const timer = window.setTimeout(() => {
        pending.current = null;
        // If the workspace cannot be reached, keep the text on this device rather than lose it;
        // the next load moves it into the workspace.
        void apiRequest(path, { method: 'PUT', json: { text: next } }).then((result) => {
          if (!result.ok) writeStorage(key, next);
        });
      }, SAVE_DELAY_MS);
      pending.current = { timer, text: next };
    },
    [key, path, signedIn],
  );

  return [value, update];
}
