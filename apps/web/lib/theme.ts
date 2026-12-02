import { BRAND } from '@omniop/brand';

export type Theme = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'omniop-theme';

/** Dark is the default; only an explicit stored "light" switches the theme. */
export function resolveTheme(stored: string | null): Theme {
  return stored === 'light' ? 'light' : 'dark';
}

/** Browser toolbar colour per theme (Android Chrome, Safari): the page background. */
export const THEME_COLOR: Record<Theme, string> = {
  dark: BRAND.dark.background,
  light: BRAND.light.background,
};

/** Applies a theme: the data attribute the CSS reads and the browser toolbar colour. */
export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme]);
}

/**
 * Inlined in <head>, after the theme-color meta, so the stored theme applies before the first paint
 * (no flash of the wrong theme, page or toolbar). Mirrors resolveTheme and applyTheme and must never
 * throw, even when storage is blocked.
 */
export const THEME_INIT_SCRIPT = `(function(){var t='dark';try{if(window.localStorage.getItem('${THEME_STORAGE_KEY}')==='light'){t='light';}}catch(e){}document.documentElement.dataset.theme=t;var m=document.querySelector('meta[name="theme-color"]');if(m){m.setAttribute('content',t==='light'?'${THEME_COLOR.light}':'${THEME_COLOR.dark}');}})();`;
