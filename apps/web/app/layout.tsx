import type { Metadata, Viewport } from 'next';
import { Fragment_Mono, Host_Grotesk } from 'next/font/google';
import type { ReactNode } from 'react';
import { SiteHeader } from '../components/site-header';
import { ENTRANCE_INIT_SCRIPT } from '../lib/entrance';
import { en } from '../lib/i18n/en';
import { THEME_INIT_SCRIPT } from '../lib/theme';
import './globals.css';
import './entrance.css';

const sans = Host_Grotesk({ subsets: ['latin'], variable: '--font-host-grotesk', display: 'swap' });
const mono = Fragment_Mono({
  subsets: ['latin'],
  weight: '400',
  variable: '--font-fragment-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: { default: en.meta.title, template: en.meta.titleTemplate },
  description: en.meta.description,
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#0A0A0B' },
    { media: '(prefers-color-scheme: light)', color: '#F7F7F4' },
  ],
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
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: static first-party script: theme and entrance mode applied before first paint */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT + ENTRANCE_INIT_SCRIPT }} />
      </head>
      <body className="flex min-h-dvh flex-col">
        <a className="skip-link" href="#main">
          {en.a11y.skipToContent}
        </a>
        <SiteHeader />
        <main id="main" className="flex flex-1 flex-col">
          {children}
        </main>
      </body>
    </html>
  );
}
