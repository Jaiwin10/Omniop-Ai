export type Theme = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'omniop-theme';

/** Dark is the default; only an explicit stored "light" switches the theme. */
export function resolveTheme(stored: string | null): Theme {
  return stored === 'light' ? 'light' : 'dark';
}

/**
 * Inlined in <head> so the stored theme applies before the first paint (no flash of the wrong
 * theme). Mirrors resolveTheme and must never throw, even when storage is blocked.
 */
export const THEME_INIT_SCRIPT = `(function(){var t='dark';try{if(window.localStorage.getItem('${THEME_STORAGE_KEY}')==='light'){t='light';}}catch(e){}document.documentElement.dataset.theme=t;})();`;
