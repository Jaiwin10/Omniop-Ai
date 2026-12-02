/**
 * Every user-facing string, in plain language. Components read from here so the interface can be
 * translated later without touching component code.
 */
export const en = {
  meta: {
    title: 'Omniop AI',
    titleTemplate: '%s · Omniop AI',
    description:
      'Describe what you want to build. Omniop works out which parts need AI, which models and services fit, and what it will cost to run.',
  },
  a11y: {
    skipToContent: 'Skip to content',
    home: 'Omniop home',
    logo: 'Omniop',
  },
  theme: {
    toLight: 'Switch to light theme',
    toDark: 'Switch to dark theme',
  },
  welcome: {
    headlineLead: 'Know how to build it',
    headlineTail: 'before you build it.',
    lede: 'Describe your idea in plain words. Omniop works out what to build, which AI and services fit, and what it will cost to run.',
  },
  status: {
    title: 'System status',
    label: 'Foundation build: internal status',
    api: { ready: 'API: ready', degraded: 'API: degraded', unreachable: 'API: unreachable' },
  },
} as const;
