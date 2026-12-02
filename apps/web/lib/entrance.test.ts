import { afterEach, describe, expect, it, vi } from 'vitest';
import { FLIGHT_MS } from './caret-flight';
import {
  CARET_FLIGHT_DELAY_MS,
  ENTRANCE_INIT_SCRIPT,
  ENTRANCE_STORAGE_KEY,
  entranceMode,
  FULL_ENTRANCE_MS,
  shouldAutofocus,
} from './entrance';

const setReducedMotion = (reduce: boolean) =>
  vi.stubGlobal(
    'matchMedia',
    (query: string) => ({ matches: reduce && query.includes('reduce') }) as MediaQueryList,
  );

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.entrance;
});

describe('entranceMode', () => {
  it('plays the full entrance once, then a brief one, and none with reduced motion', () => {
    expect(entranceMode({ visitedBefore: false, reducedMotion: false })).toBe('full');
    expect(entranceMode({ visitedBefore: true, reducedMotion: false })).toBe('brief');
    expect(entranceMode({ visitedBefore: false, reducedMotion: true })).toBe('none');
    expect(entranceMode({ visitedBefore: true, reducedMotion: true })).toBe('none');
  });
});

describe('entrance budget', () => {
  it('lands the caret flight inside the 1.6 s first-visit choreography', () => {
    expect(FULL_ENTRANCE_MS).toBe(1600);
    expect(CARET_FLIGHT_DELAY_MS + FLIGHT_MS).toBeLessThanOrEqual(FULL_ENTRANCE_MS);
  });
});

describe('shouldAutofocus', () => {
  it('only focuses the prompt automatically on devices with a precise pointer (no surprise keyboards)', () => {
    expect(shouldAutofocus({ finePointer: true })).toBe(true);
    expect(shouldAutofocus({ finePointer: false })).toBe(false);
  });
});

describe('ENTRANCE_INIT_SCRIPT (runs before first paint)', () => {
  const run = () => new Function(ENTRANCE_INIT_SCRIPT)();

  it('chooses full on a first visit and remembers the visit', () => {
    setReducedMotion(false);
    run();
    expect(document.documentElement.dataset.entrance).toBe('full');
    expect(window.localStorage.getItem(ENTRANCE_STORAGE_KEY)).toBe('1');
  });

  it('chooses brief on a return visit', () => {
    setReducedMotion(false);
    window.localStorage.setItem(ENTRANCE_STORAGE_KEY, '1');
    run();
    expect(document.documentElement.dataset.entrance).toBe('brief');
  });

  it('chooses none when reduced motion is requested', () => {
    setReducedMotion(true);
    run();
    expect(document.documentElement.dataset.entrance).toBe('none');
  });

  it('still works when storage is blocked', () => {
    setReducedMotion(false);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    expect(run).not.toThrow();
    expect(document.documentElement.dataset.entrance).toBe('full');
  });
});
