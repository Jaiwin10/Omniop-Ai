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
  site: {
    stage: 'Private beta',
  },
  theme: {
    toLight: 'Switch to light theme',
    toDark: 'Switch to dark theme',
  },
  welcome: {
    headlineLead: 'Know how to build it',
    headlineTail: 'before you build it.',
    lede: 'Describe your idea in plain words. Omniop works out what to build, which AI and services fit, and what it will cost to run.',
    modeGroup: 'What would you like to do?',
    modes: { plan: 'Plan a project', chat: 'Ask anything' },
    promptLabel: { plan: 'Describe what you want to build', chat: 'Ask Omniop anything' },
    placeholder: { plan: 'Describe what you want to build…', chat: 'Ask Omniop anything…' },
    submit: { plan: 'Plan this project', chat: 'Ask' },
    emptyPrompt: 'Write a sentence or two first. Plain words are perfect.',
    pending: {
      plan: 'Saved on this device. Project planning opens in an upcoming preview build, and your description will be waiting here.',
      chat: 'Saved on this device. Chat opens in an upcoming preview build, and your question will be waiting here.',
    },
    suggestionsLabel: 'Try an example',
    suggestions: {
      plan: [
        'A recruitment platform that ranks candidates for a small team',
        'A support assistant that answers from my help articles',
        'Can I build a resume screener for free?',
      ],
      chat: [
        'Which AI model is best for summarising contracts?',
        'Explain embeddings like I am new to AI',
        'What does it cost to run a chatbot for 1,000 users?',
      ],
    },
    facts: [
      'Neutral across AI providers',
      'No paid placements',
      'Your data is never used for training',
    ],
  },
  status: {
    title: 'System status',
    label: 'Foundation build: internal status',
    api: { ready: 'API: ready', degraded: 'API: degraded', unreachable: 'API: unreachable' },
  },
} as const;
