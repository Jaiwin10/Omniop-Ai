import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
