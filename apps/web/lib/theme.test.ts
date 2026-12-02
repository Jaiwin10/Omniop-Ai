import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveTheme, THEME_COLOR, THEME_INIT_SCRIPT, THEME_STORAGE_KEY } from './theme';

afterEach(() => vi.restoreAllMocks());

describe('resolveTheme', () => {
  it('defaults to dark and ignores unknown values', () => {
    expect(resolveTheme(null)).toBe('dark');
    expect(resolveTheme('purple')).toBe('dark');
    expect(resolveTheme('dark')).toBe('dark');
    expect(resolveTheme('light')).toBe('light');
  });
});

describe('THEME_INIT_SCRIPT (runs before first paint)', () => {
  const run = () => new Function(THEME_INIT_SCRIPT)();

  it('applies a stored light theme', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
    run();
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('colours the browser toolbar for the app theme, not the system one', () => {
    document.head.innerHTML = `<meta name="theme-color" content="${THEME_COLOR.dark}">`;
    const toolbar = () =>
      document.querySelector('meta[name="theme-color"]')?.getAttribute('content');
    window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
    run();
    expect(toolbar()).toBe(THEME_COLOR.light);
    window.localStorage.removeItem(THEME_STORAGE_KEY);
    run();
    expect(toolbar()).toBe(THEME_COLOR.dark);
    expect(THEME_COLOR).toEqual({ dark: '#0A0A0B', light: '#F7F7F4' });
  });

  it('falls back to dark without throwing when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    expect(run).not.toThrow();
    expect(document.documentElement.dataset.theme).toBe('dark');
  });
});
