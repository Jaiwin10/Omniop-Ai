'use client';

import { usePathname } from 'next/navigation';
import { en } from '../lib/i18n/en';
import { useViewer } from './viewer-provider';

const MODELS = { href: '/models', label: en.models.navLink };
const CHECK = { href: '/check', label: en.check.navLink };
const SIGNED_IN = [
  { href: '/projects', label: en.projects.navLink },
  { href: '/chat', label: en.chat.navLink },
  MODELS,
  CHECK,
];

/** The main places, in the header on wide screens. Phones have them in the menu and the footer. */
export function HeaderNav() {
  const viewer = useViewer();
  const path = usePathname() ?? '';
  if (viewer.status === 'loading') return null;
  return (
    <nav aria-label={en.a11y.mainNav} className="hidden md:block">
      <ul className="flex items-center gap-1">
        {(viewer.viewer ? SIGNED_IN : [MODELS, CHECK]).map((place) => (
          // Four places are too wide for a small tablet; the menu and the footer have this one too.
          <li key={place.href} className={place === CHECK ? 'max-lg:hidden' : undefined}>
            <a
              href={place.href}
              aria-current={
                path === place.href || path.startsWith(`${place.href}/`) ? 'page' : undefined
              }
              className="inline-flex min-h-11 items-center rounded-full px-4 text-muted text-sm transition-colors duration-150 hover:text-fg aria-[current]:text-fg"
            >
              {place.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
