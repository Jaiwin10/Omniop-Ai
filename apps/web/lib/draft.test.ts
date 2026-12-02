import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubFetch } from '../test/fetch-stub';
import { useDraft } from './draft';

afterEach(() => vi.restoreAllMocks());

describe('useDraft', () => {
  it('saves as you type and restores after a reload', () => {
    const first = renderHook(() => useDraft('omniop-draft'));
    act(() => first.result.current[1]('An app for dog walkers'));
    first.unmount();
    const second = renderHook(() => useDraft('omniop-draft'));
    expect(second.result.current[0]).toBe('An app for dog walkers');
  });

  it('keeps working in memory when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    const { result } = renderHook(() => useDraft('omniop-draft'));
    act(() => result.current[1]('Still here'));
    expect(result.current[0]).toBe('Still here');
  });
});

describe('useDraft when signed in', () => {
  const PATH = '/api/v1/drafts/omniop-draft';
  const saved = (text: string) => ({ key: 'omniop-draft', text, updatedAt: null });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('moves a draft from this device into the workspace once, then forgets the device copy', async () => {
    window.localStorage.setItem('omniop-draft', 'My device idea');
    const { calls } = stubFetch({
      [`GET ${PATH}`]: { status: 200, body: saved('') },
      [`PUT ${PATH}`]: { status: 200, body: saved('My device idea') },
    });
    const { result } = renderHook(() => useDraft('omniop-draft', { signedIn: true }));
    await waitFor(() => expect(result.current[0]).toBe('My device idea'));
    await waitFor(() =>
      expect(calls.filter((call) => call.method === 'PUT')).toEqual([
        { method: 'PUT', path: PATH, body: { text: 'My device idea' } },
      ]),
    );
    expect(window.localStorage.getItem('omniop-draft')).toBe('');
  });

  it('shows the workspace draft and keeps nothing on this device', async () => {
    window.localStorage.setItem('omniop-draft', 'Old device text');
    stubFetch({ [`GET ${PATH}`]: { status: 200, body: saved('From my workspace') } });
    const { result } = renderHook(() => useDraft('omniop-draft', { signedIn: true }));
    await waitFor(() => expect(result.current[0]).toBe('From my workspace'));
    expect(window.localStorage.getItem('omniop-draft')).toBe('');
  });

  it('saves edits to the workspace after a quiet pause, not on every keystroke', async () => {
    const { calls } = stubFetch({
      [`GET ${PATH}`]: { status: 200, body: saved('') },
      [`PUT ${PATH}`]: { status: 200, body: saved('ab') },
    });
    const { result } = renderHook(() => useDraft('omniop-draft', { signedIn: true }));
    await waitFor(() => expect(calls).toHaveLength(1));
    vi.useFakeTimers();
    act(() => {
      result.current[1]('a');
      result.current[1]('ab');
    });
    expect(calls.filter((call) => call.method === 'PUT')).toHaveLength(0);
    await act(async () => {
      vi.advanceTimersByTime(600);
    });
    expect(calls.filter((call) => call.method === 'PUT').map((call) => call.body)).toEqual([
      { text: 'ab' },
    ]);
    expect(window.localStorage.getItem('omniop-draft')).toBeNull();
  });

  it('keeps an edit on this device when the workspace cannot be reached', async () => {
    const { calls } = stubFetch({
      [`GET ${PATH}`]: { status: 200, body: saved('') },
      [`PUT ${PATH}`]: { status: 503, body: {} },
    });
    const { result } = renderHook(() => useDraft('omniop-draft', { signedIn: true }));
    await waitFor(() => expect(calls).toHaveLength(1));
    act(() => result.current[1]('Written while offline'));
    await waitFor(() =>
      expect(window.localStorage.getItem('omniop-draft')).toBe('Written while offline'),
    );
  });
});
