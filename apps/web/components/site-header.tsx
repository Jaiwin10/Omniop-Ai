import { en } from '../lib/i18n/en';
import { AccountMenu } from './auth/account-menu';
import { FocusLockup } from './brand/focus-mark';
import { FeedbackButton } from './feedback/feedback';
import { ThemeToggle } from './theme-toggle';

export function SiteHeader() {
  return (
    <header className="enter-down flex print:hidden items-center justify-between px-5 pt-4 pb-2 sm:px-10 sm:pt-6 short:sm:pt-4">
      <a
        href="/"
        aria-label={en.a11y.home}
        className="flex min-h-11 items-center rounded-md text-[1.5rem] text-fg"
      >
        <FocusLockup />
      </a>
      <div className="flex items-center gap-2 sm:gap-3">
        <p className="hidden items-center gap-2 rounded-full sm:inline-flex border border-line px-3 py-1.5 font-mono text-[length:var(--o-text-label)] text-muted uppercase leading-none tracking-[var(--o-tracking-label)]">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />
          {en.site.stage}
        </p>
        <FeedbackButton />
        <ThemeToggle />
        <AccountMenu />
      </div>
    </header>
  );
}
