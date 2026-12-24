import { en } from '../lib/i18n/en';
import { AccountMenu } from './auth/account-menu';
import { LensLockup } from './brand/lens-mark';
import { FeedbackButton } from './feedback/feedback';
import { HeaderNav } from './header-nav';
import { ThemeToggle } from './theme-toggle';

export function SiteHeader() {
  return (
    <header className="enter-down flex print:hidden items-center justify-between px-5 pt-4 pb-2 sm:px-10 sm:pt-6 short:sm:pt-4">
      <div className="flex items-center gap-6">
        <a
          href="/"
          aria-label={en.a11y.home}
          className="flex min-h-11 items-center rounded-md text-[1.5rem] text-fg"
        >
          <LensLockup />
        </a>
        <p className="-ml-4 hidden text-muted text-sm sm:block">{en.site.stage}</p>
        <HeaderNav />
      </div>
      <div className="flex items-center gap-2 sm:gap-3">
        <FeedbackButton />
        <ThemeToggle />
        <AccountMenu />
      </div>
    </header>
  );
}
