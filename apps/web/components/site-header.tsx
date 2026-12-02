import { en } from '../lib/i18n/en';
import { FocusMark } from './brand/focus-mark';
import { ThemeToggle } from './theme-toggle';

export function SiteHeader() {
  return (
    <header className="enter-down flex items-center justify-between px-5 pt-4 pb-2 sm:px-10 sm:pt-6 short:sm:pt-4">
      <a
        href="/"
        aria-label={en.a11y.home}
        className="flex min-h-11 items-center gap-2.5 rounded-md text-fg"
      >
        <FocusMark className="size-7" />
        <span className="font-medium text-[1.3125rem] leading-none tracking-[-0.045em]">
          omniop
        </span>
      </a>
      <div className="flex items-center gap-3">
        <p className="inline-flex items-center gap-2 rounded-full border border-line px-3 py-1.5 font-mono text-[length:var(--o-text-label)] text-muted uppercase leading-none tracking-[var(--o-tracking-label)]">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />
          {en.site.stage}
        </p>
        <ThemeToggle />
      </div>
    </header>
  );
}
