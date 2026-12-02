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
    pendingSaved: {
      plan: 'Saved to your workspace. Project planning opens in an upcoming preview build, and your description will be waiting here.',
      chat: 'Saved to your workspace. Chat opens in an upcoming preview build, and your question will be waiting here.',
    },
    inviteOnly: 'Omniop is invite-only for now.',
    joinWaitlist: 'Join the waitlist',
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
  account: {
    title: 'Your account',
    signedInAs: 'Signed in as',
    privacy: {
      title: 'Privacy',
      usageLearning: 'Help improve Omniop with how I use it',
      usageLearningHelp:
        "Off unless you turn it on. We'd learn from how features are used, never from what you write.",
      saveFailed: "That didn't save. Please try again.",
      promisesTitle: 'Always true',
      promises: [
        'Your data is never used to train AI models.',
        'You can download or delete everything, anytime.',
        'No paid placements: recommendations are never for sale.',
      ],
    },
    data: {
      title: 'Your data',
      help: 'A file with everything Omniop stores about you: your account, sign-ins, drafts and privacy choices.',
      download: 'Download my data',
    },
    delete: {
      title: 'Delete account',
      help: "This permanently deletes your account, your workspace and everything in it. It can't be undone.",
      typeEmail: 'Type your email to confirm',
      confirm: 'Delete my account',
      deleting: 'Deleting…',
      notFresh: 'For your safety, sign in again to confirm, then come back here.',
      signInAgain: 'Sign in again',
      failed: "That didn't work. Please try again.",
    },
  },
  waitlist: {
    title: 'Join the private beta',
    lede: "Omniop is invite-only while we build it with early users. Leave your email and we'll write when there's a spot.",
    emailLabel: 'Email',
    noteLabel: 'What would you like to build? (optional)',
    submit: 'Join the waitlist',
    submitting: 'Joining…',
    notice: "We'll only use your email to let you in, and you can ask us to remove it anytime.",
    success: "You're on the list. We'll email you when there's a spot.",
    errors: {
      invalid: 'Check your email address, and keep the note under 500 characters.',
      rate_limited: 'Too many tries. Wait a minute, then try again.',
      generic: "That didn't work. Please try again.",
    },
  },
  admin: {
    title: 'Admin',
    loadFailed: "The lists didn't load. Reload the page to try again.",
    invite: {
      title: 'Invite someone',
      emailLabel: 'Email',
      submit: 'Send invite',
      sending: 'Sending…',
      sent: 'Invite sent.',
      notSent:
        "The invite is saved, but the email wasn't sent (email isn't set up yet). Share this sign-in link:",
      failed: "That didn't work. Please try again.",
    },
    waitlist: {
      title: 'Waitlist',
      empty: 'Nobody is waiting.',
      email: 'Email',
      note: 'Note',
      joined: 'Joined',
      action: 'Action',
      invite: 'Invite',
      invited: 'Invited',
    },
    invites: {
      title: 'Invites',
      empty: 'No invites yet.',
      email: 'Email',
      status: 'Status',
      sent: 'Sent',
      action: 'Action',
      revoke: 'Revoke',
      statuses: {
        pending: 'Pending',
        accepted: 'Accepted',
        revoked: 'Revoked',
        expired: 'Expired',
      },
    },
  },
  status: {
    title: 'System status',
    label: 'Foundation build: internal status',
    api: { ready: 'API: ready', degraded: 'API: degraded', unreachable: 'API: unreachable' },
  },
} as const;
