'use client';

import { useEffect, useState } from 'react';
import { en } from '../lib/i18n/en';
import { writeStorage } from '../lib/storage';
import { resolveTheme, THEME_STORAGE_KEY, type Theme } from '../lib/theme';

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>('dark');

  useEffect(() => {
    setTheme(resolveTheme(document.documentElement.dataset.theme ?? null));
  }, []);

  const next: Theme = theme === 'dark' ? 'light' : 'dark';

  return (
    <button
      type="button"
      className="grid size-11 place-items-center rounded-full text-muted transition-colors duration-150 hover:bg-raised hover:text-fg"
      aria-label={next === 'light' ? en.theme.toLight : en.theme.toDark}
      onClick={() => {
        document.documentElement.dataset.theme = next;
        writeStorage(THEME_STORAGE_KEY, next);
        setTheme(next);
      }}
    >
      {/* Both icons render; CSS picks one from data-theme, which is set before the first paint. */}
      <svg
        data-icon="sun"
        className="light:hidden"
        aria-hidden="true"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      >
        <circle cx="12" cy="12" r="4.2" />
        <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
      </svg>
      <svg
        data-icon="moon"
        className="hidden light:block"
        aria-hidden="true"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      >
        <path d="M20.2 14.6A8.5 8.5 0 0 1 9.4 3.8a8.5 8.5 0 1 0 10.8 10.8Z" />
      </svg>
    </button>
  );
}
