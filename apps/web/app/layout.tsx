import type { Metadata } from 'next';
import { Fragment_Mono, Host_Grotesk } from 'next/font/google';
import type { ReactNode } from 'react';
import { ServiceNotice } from '../components/service-notice';
import { SiteHeader } from '../components/site-header';
import { ViewerProvider } from '../components/viewer-provider';
import { ENTRANCE_INIT_SCRIPT } from '../lib/entrance';
import { en } from '../lib/i18n/en';
import { THEME_COLOR, THEME_INIT_SCRIPT } from '../lib/theme';
import './globals.css';
import './entrance.css';

const sans = Host_Grotesk({ subsets: ['latin'], variable: '--font-host-grotesk', display: 'swap' });
const mono = Fragment_Mono({
  subsets: ['latin'],
  weight: '400',
  variable: '--font-fragment-mono',
  // Only code and model ids use it, so pages without them do not fetch it.
  preload: false,
  display: 'swap',
});

export const metadata: Metadata = {
  title: { default: en.meta.title, template: en.meta.titleTemplate },
  description: en.meta.description,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      data-theme="dark"
      className={`${sans.variable} ${mono.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Follows the app's theme (set below before the first paint), not the system's. */}
        <meta name="theme-color" content={THEME_COLOR.dark} suppressHydrationWarning />
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: static first-party script: theme and entrance mode applied before first paint */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT + ENTRANCE_INIT_SCRIPT }} />
      </head>
      <body className="flex min-h-dvh flex-col">
        <a className="skip-link" href="#main">
          {en.a11y.skipToContent}
        </a>
        <ViewerProvider>
          <SiteHeader />
          <ServiceNotice />
          <main id="main" className="flex flex-1 flex-col">
            {children}
          </main>
          <footer className="flex flex-wrap justify-center gap-y-1 px-3 sm:gap-x-5 py-4 text-muted text-xs">
            <a
              href="/models"
              className="inline-flex min-h-11 min-w-11 items-center justify-center px-2 hover:text-fg"
            >
              {en.models.navLink}
            </a>
            <a
              href="/check"
              className="inline-flex min-h-11 min-w-11 items-center justify-center px-2 hover:text-fg"
            >
              {en.check.navLink}
            </a>
            <a
              href="/privacy"
              className="inline-flex min-h-11 min-w-11 items-center justify-center px-2 hover:text-fg"
            >
              {en.footer.privacy}
            </a>
            <a
              href="/terms"
              className="inline-flex min-h-11 min-w-11 items-center justify-center px-2 hover:text-fg"
            >
              {en.footer.terms}
            </a>
            <a
              href="/status"
              className="inline-flex min-h-11 min-w-11 items-center justify-center px-2 hover:text-fg"
            >
              {en.footer.status}
            </a>
          </footer>
        </ViewerProvider>
      </body>
    </html>
  );
}
