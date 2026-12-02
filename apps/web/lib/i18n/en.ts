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
        'A hiring tool that ranks candidates for a small team',
        'A support bot that answers from our help docs',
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
  auth: {
    title: 'Sign in to Omniop',
    lede: 'Use the email address your invite was sent to.',
    emailLabel: 'Email',
    sendCode: 'Email me a code',
    sending: 'Sending…',
    codeSent:
      'If this email has an invite or an account, a 6-digit code is on its way. It works for 5 minutes.',
    codeLabel: '6-digit code',
    verify: 'Sign in',
    verifying: 'Signing in…',
    resend: 'Send a new code',
    changeEmail: 'Use a different email',
    noInvite: 'No invite yet?',
    joinWaitlist: 'Join the waitlist',
    or: 'or',
    continueWith: { google: 'Continue with Google', github: 'Continue with GitHub' },
    errors: {
      email_unavailable:
        "Email sign-in isn't available yet. Try another way to sign in, or come back soon.",
      invite_required:
        "This account isn't invited yet. Omniop is in private beta: join the waitlist and we'll email you when there's a spot.",
      rate_limited: 'Too many tries. Wait a minute, then try again.',
      invalid_code: "That code didn't work. Check the latest email, or send a new code.",
      generic: "Sign-in didn't work. Please try again.",
    },
  },
  accountMenu: {
    menu: 'Account menu',
    signIn: 'Sign in',
    account: 'Account',
    admin: 'Admin',
    signOut: 'Sign out',
  },
  status: {
    title: 'System status',
    label: 'Foundation build: internal status',
    api: { ready: 'API: ready', degraded: 'API: degraded', unreachable: 'API: unreachable' },
  },
} as const;
