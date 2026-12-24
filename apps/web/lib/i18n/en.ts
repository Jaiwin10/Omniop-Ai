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
    mainNav: 'Main',
    skipToContent: 'Skip to content',
    home: 'Omniop home',
    logo: 'Omniop',
  },
  site: {
    stage: 'Beta',
  },
  footer: { privacy: 'Privacy', terms: 'Terms', status: 'Status' },
  aiNotice: {
    free: "Omniop's AI runs on Google's free plan, so Google may use what you send to improve its products. Please don't include sensitive or personal information.",
    more: 'How your data is used',
  },
  service: {
    away: "Omniop can't reach its data right now, so signing in, planning and chat are paused. This page checks again by itself.",
    check: 'Check again',
    checking: 'Checking…',
  },
  notFound: {
    title: 'This page does not exist',
    lede: 'The link may be old or mistyped.',
    home: 'Go to the home page',
  },
  pageError: {
    title: 'This page did not load',
    lede: 'Something went wrong on our side, not yours. It is usually short: try again in a moment.',
    retry: 'Try this page again',
    status: 'See the system status',
    reference: (digest: string) => `Reference for support: ${digest}`,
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
      plan: 'Saved on this device. Sign in to turn it into a plan; your description will be waiting.',
      chat: 'Saved on this device. Sign in to ask; your question will be waiting.',
    },
    pendingSaved: {
      plan: 'Saved to your workspace.',
      chat: 'Saved to your workspace. Open Chat from the account menu to ask it.',
    },
    signInToContinue: 'Sign in to continue',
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
    /** On the free AI plan Google may use prompts, so the strip promises only what stays true. */
    factsFree: ['Neutral across AI providers', 'No paid placements', 'Your data is never sold'],
    markLabel: 'Ask Omniop: go to the prompt',
    name: 'omniop',
    tagline: 'Know how to build it before you build it.',
    hint: 'Move to shape the silk · scroll or hold to enter',
    /** With reduced motion the silk is a still image, so the hint does not promise movement (KI-104). */
    hintStill: 'Scroll or hold to enter',
    nav: { label: 'Home sections', why: 'Why', how: 'How it works', ask: 'Ask', start: 'Start' },
    mark: {
      title: 'The mark',
      text: 'A solid circle with a liquid lens inside: seeing clearly through the noise. On screen the lens is alive. It follows you, stretches as it moves, and asks how it can help.',
    },
    start: 'Start planning',
    askTitle: 'Ask Omniop',
    greeting: 'How may I help you?',
    story: {
      statementLabel: 'Why Omniop',
      eyebrow: 'Why Omniop',
      statement:
        'Most teams pick an AI model on a hunch and learn what it really costs months later. Omniop shows how to *build it, what it will *cost, and whether it *works, before you spend a rupee.',
      stepsTitle: 'From an idea to a plan you can trust',
      stepsLede:
        'Describe what you want to build. Every price has a source and a date, and nothing is guessed.',
      steps: [
        {
          title: 'Understand',
          text: 'Your idea in plain words becomes clear requirements, and which parts truly need AI.',
        },
        {
          title: 'Design',
          text: 'Ways to build it, each with its monthly cost range and the evidence behind it.',
        },
        {
          title: 'Prove',
          text: 'Run models on your own examples and see the real cost of each correct answer.',
        },
        {
          title: 'Price',
          text: 'Costs and margins from 100 to 100,000 users, in dollars, rupees, euros or pounds.',
        },
        {
          title: 'Hand off',
          text: 'A package your developers and AI coding tools can build from, watched for price changes.',
        },
      ],
    },
  },
  auth: {
    title: 'Sign in to Omniop',
    lede: 'Sign in, or create your account in a few seconds.',
    noMethods: "Sign-in isn't available right now. Please come back soon.",
    agree: 'By continuing you agree to the',
    termsLink: 'Terms of use',
    and: 'and the',
    privacyLink: 'Privacy policy',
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
      promisesFree: [
        'Omniop never uses your data to train AI models.',
        "Omniop's AI runs on Google's free plan: Google may use what you send to the AI to improve its products. Don't include sensitive information.",
        'You can download or delete everything, anytime.',
        'No paid placements: recommendations are never for sale.',
      ],
      promises: [
        'Your data is never used to train AI models.',
        'You can download or delete everything, anytime.',
        'No paid placements: recommendations are never for sale.',
      ],
    },
    sessions: {
      title: 'Devices',
      help: 'If you signed in on a device you no longer have or trust, sign it out from here.',
      loading: 'Loading…',
      loadFailed: "We couldn't load your sign-ins. Refresh to try again.",
      unknownDevice: 'Unknown device',
      thisDevice: 'This device',
      signedIn: 'Signed in',
      lastActive: 'last active',
      signOut: 'Sign out',
      signOutLabel: (device: string) => `Sign out ${device}`,
      signOutOthers: 'Sign out of all other devices',
      signingOut: 'Signing out…',
      onlyThis: 'You are only signed in here.',
      done: 'Every other device is signed out.',
      failed: "That didn't work. Please try again.",
    },
    codingTools: {
      title: 'Use Omniop in your coding tools',
      help: 'Let Claude Code, Cursor or any tool that supports MCP look up live model prices and work out costs from Omniop while you build. Look-ups use no AI, so they never count toward your AI allowance.',
      loading: 'Loading…',
      loadFailed: "We couldn't load your keys. Refresh to try again.",
      nameLabel: 'Key name',
      defaultName: 'Claude Code',
      make: 'Make a key',
      making: 'Making…',
      none: 'You have no keys yet.',
      made: 'Made',
      lastUsed: 'last used',
      neverUsed: 'never used',
      revoke: 'Revoke',
      revokeLabel: (name: string) => `Revoke ${name}`,
      revoking: 'Revoking…',
      showOnce: "Copy this key now. You won't be able to see it again.",
      claudeCode: 'Claude Code: run this once in a terminal',
      cursor: 'Cursor: add this to .cursor/mcp.json',
      other: 'Other tools: server address, then send the key as an Authorization: Bearer header',
      done: 'Done',
      tryIt:
        'Then ask your tool something like: “Use Omniop to find the cheapest model that can call tools, and estimate the cost of 1 million requests a month.”',
      failed: "That didn't work. Please try again.",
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
  feedback: {
    open: 'Feedback',
    title: 'Send feedback',
    label: 'What worked, what confused you, or what is missing?',
    help: 'Only the Omniop team reads this. It is kept with your account and deleted with it.',
    send: 'Send feedback',
    cancel: 'Close',
    thanks: 'Thank you. The Omniop team will read it.',
    failed: "That didn't send. Please try again.",
  },
  onboarding: {
    title: 'How Omniop works',
    steps: [
      {
        title: 'Describe what you want to build',
        body: 'In plain words. Omniop works out what it needs and which parts need AI, and asks at most five questions.',
      },
      {
        title: 'Confirm and compare options',
        body: 'See ways to build it, each with its monthly cost, the evidence behind it, and a diagram.',
      },
      {
        title: 'Check the money',
        body: 'Enter your price to see running costs, margins and break-even as you grow.',
      },
      {
        title: 'Test on your own examples',
        body: 'With your own key, see which models answer correctly and what each correct answer costs.',
      },
      {
        title: 'Hand it to your builders',
        body: 'Approve an option to get a package for developers and AI coding tools, and watch it for price changes.',
      },
    ],
  },
  admin: {
    feedback: {
      title: 'Feedback',
      none: 'No feedback yet.',
      from: (email: string, page: string, when: string) => `${email} · ${page} · ${when}`,
      markHandled: 'Mark as handled',
      handled: 'Handled',
    },
    people: {
      title: 'People',
      lede: 'Everyone with an account: when they joined, when they were last active, their projects and AI spend this month.',
      email: 'Email',
      plan: 'Plan',
      joined: 'Joined',
      lastActive: 'Last active',
      projects: 'Projects',
      spend: 'AI spend (month)',
      status: 'Status',
      active: 'Active',
      suspended: 'Suspended',
      admin: 'Admin',
      suspend: (email: string) => `Suspend ${email}`,
      restore: (email: string) => `Restore ${email}`,
      confirm: (email: string) =>
        `Suspend ${email}? They are signed out everywhere and cannot sign in until restored.`,
      never: '—',
    },
    system: {
      title: 'System',
      databaseOk: 'Database: working',
      databaseDown: 'Database: not reachable',
      uptime: (hours: string) => `Running for ${hours} hours`,
      registry: (source: string, status: string, when: string) => `${source}: ${status}, ${when}`,
      watch: (when: string) => `Stack Watch last checked ${when}`,
      watchNever: 'Stack Watch has not checked yet',
      runs: (n: number) => `${n} ProofLab test${n === 1 ? '' : 's'} running`,
      openFeedback: (n: number) => `${n} feedback message${n === 1 ? '' : 's'} to read`,
      spend: (usd: string) => `Omniop AI spend this month: ${usd}`,
      check: (name: string, ok: boolean, detail?: string) =>
        `Check ${name}: ${ok ? 'passing' : 'failing'}${detail ? ` (${detail})` : ''}`,
      keyVaultOk: "People's own API keys: can be stored (encryption key set)",
      keyVaultMissing:
        "People's own API keys: cannot be stored until KEY_ENCRYPTION_KEY is set on the server",
      requests: 'Requests since start (by route)',
      route: 'Route',
      count: 'Requests',
      errors: 'Errors (4xx / 5xx)',
      p95: 'Slowest 5%',
    },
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
    spend: {
      title: 'AI spend',
      lede: "Omniop's own AI calls this month, against the hard monthly limit. Each call reserves its most expensive possible cost first, so the limit is never passed.",
      used: (used: string, cap: string) => `${used} of ${cap} used this month`,
      meter: 'AI budget used this month',
      reserved: (amount: string) => `Includes ${amount} reserved for replies in progress.`,
      byModel: 'By model',
      calls: (n: number) => (n === 1 ? '1 call' : `${n} calls`),
      none: 'No AI calls yet this month.',
      pause: 'Pause AI',
      pauseHelp: 'Stops every AI feature for everyone at once, until you turn it back on.',
      confirmPause: 'Pause all AI features for everyone now?',
      pausedNote: 'AI is paused. People see a message saying so.',
      failed: "That didn't work. Please try again.",
      loadFailed: "AI spend didn't load. Reload the page to try again.",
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
  chat: {
    title: 'Chat',
    navLink: 'Chat',
    newChat: 'New chat',
    conversations: 'Conversations',
    search: 'Search conversations',
    noConversations: 'No conversations yet.',
    noMatches: 'Nothing matches that search.',
    showList: 'Show conversations',
    hideList: 'Hide conversations',
    hello: "Hi, I'm Omniop",
    emptyTitle: 'How may I help you?',
    emptyLede:
      'Tell me what you want to build. I answer in plain words, look up real model prices with their sources, and never make up prices or benchmarks.',
    canLabel: 'What Omniop can do',
    can: [
      'Live model prices, with sources',
      'Costs in your currency',
      'Plans your developers can build from',
    ],
    sidebar: {
      explore: 'Explore',
      projects: 'Projects',
      models: 'Model explorer',
      compare: 'Compare models',
      you: 'You',
      settings: 'Settings',
      codingTools: 'Connect coding tools',
      admin: 'Admin',
      dataFree:
        "Omniop's AI runs on Google's free plan, so Google may use what you send to improve its products.",
      dataPaid: 'Your chats are never used to train AI models.',
      dataLink: 'How your data is used',
    },
    startersLabel: 'Start with one of these',
    starters: [
      {
        title: 'Plan a product',
        prompt: 'I want to build a support bot that answers from our help docs. Where do I start?',
      },
      {
        title: 'Compare models',
        prompt: 'Which models can summarise long PDFs, and what does each cost?',
      },
      {
        title: 'Estimate costs',
        prompt: 'What does it cost to run a chatbot for 1,000 users a month?',
      },
      {
        title: 'Learn the basics',
        prompt: 'Explain embeddings like I am new to AI.',
      },
    ],
    followUps: [
      'How would this scale to 10,000 users?',
      'Are there cheaper options?',
      'Explain that more simply',
    ],
    sendHint: 'Enter to send · Shift + Enter for a new line',
    charsLeft: (n: number) => `${n.toLocaleString('en')} characters left`,
    groups: { today: 'Today', yesterday: 'Yesterday', week: 'Previous 7 days', older: 'Older' },
    promptLabel: 'Message Omniop',
    placeholder: 'Ask about building with AI…',
    send: 'Send',
    stop: 'Stop',
    you: 'You',
    omniop: 'Omniop',
    thinking: 'Thinking…',
    lookingUp: 'Checking the model catalogue…',
    updatingProject: 'Updating your project…',
    planning: 'Planning',
    planningDone: 'Options ready',
    openPlan: 'Open the full plan',
    standIn: 'Test stand-in, not a real AI',
    copy: 'Copy',
    copied: 'Copied',
    regenerate: 'Regenerate',
    retry: 'Try again',
    edit: 'Edit',
    saveEdit: 'Send edited message',
    cancelEdit: 'Cancel',
    editLabel: 'Edit your message',
    helpful: 'Helpful',
    notHelpful: 'Not helpful',
    feedbackSaved: 'Thanks for the feedback.',
    delete: 'Delete conversation',
    confirmDelete: 'Delete this conversation? This cannot be undone.',
    loadFailed: "This conversation didn't load. Reload the page to try again.",
    notFound: "This conversation doesn't exist or was deleted.",
    endings: {
      stopped: 'You stopped this reply.',
      interrupted: 'This reply was cut off.',
      length_limit: 'This reply reached its length limit.',
      reply_refused: "Omniop's AI provider declined to answer this. Try rephrasing.",
      provider_busy: 'The AI provider was busy and the reply did not finish.',
      provider_failed: 'The reply could not be finished.',
    },
    errors: {
      ai_budget_reached: (resumes: string) =>
        `Omniop has reached this month's AI budget. Chat resumes on ${resumes}.`,
      ai_quota_reached: "You've reached today's AI limit. It resets at midnight UTC.",
      ai_paused: 'AI is paused by the Omniop team for now. Please try again later.',
      ai_unavailable: 'AI is not available right now. Please try again later.',
      rate_limited: 'Too many messages at once. Wait a moment, then try again.',
      generic: "That didn't work. Please try again.",
    },
    model: (model: string) => `Model: ${model}`,
  },
  projects: {
    title: 'Projects',
    navLink: 'Projects',
    lede: 'Describe what you want to build. Omniop works out what it needs, which parts need AI, and what to ask you.',
    newTitle: 'Describe a new project',
    descriptionLabel: 'What do you want to build?',
    descriptionHelp:
      'Who uses it, what it does for them, roughly how many people, and any budget or privacy needs.',
    analyse: 'Analyse',
    analysing: 'Reading your description…',
    none: 'No projects yet.',
    statuses: { draft: 'Draft', confirmed: 'Confirmed' } as Record<string, string>,
    understood: "Here's what I understood",
    understoodLede: 'Check these facts. Anything marked Assumed is a guess you can correct.',
    edit: 'Edit',
    save: 'Save changes',
    cancel: 'Cancel',
    saveFailed: "That didn't save. Check the highlighted values and try again.",
    origins: {
      stated: 'You said',
      assumed: 'Assumed',
      answered: 'You answered',
      edited: 'You edited',
    } as Record<string, string>,
    facts: {
      summary: 'Summary',
      productType: 'Kind of product',
      monthlyUsers: 'People per month',
      requestsPerUserPerMonth: 'Uses per person per month',
      budget: 'Monthly running budget',
      languages: 'Languages',
      sensitiveData: 'Sensitive data',
      dataResidency: 'Where data must stay',
      latency: 'Response time',
      capabilities: 'What it needs to do',
    } as Record<string, string>,
    notSet: 'Not set',
    yes: 'Yes',
    no: 'No',
    latency: { interactive: 'While people wait', batch: 'Later is fine' } as Record<string, string>,
    questionsTitle: 'A few questions',
    questionsLede: 'Answer what you can. Skipping is fine; Omniop uses the default shown.',
    skipQuestion: (prompt: string) => `Skip: ${prompt}`,
    saveAnswers: 'Save answers',
    answersFailed: "Those answers didn't fit. Check them and try again.",
    money: { amount: 'Amount', currency: 'Currency' },
    languagesHelp: 'Separate languages with commas.',
    componentsTitle: 'Do I even need AI?',
    componentsLede:
      'Each part of the project, and whether it needs AI. Conventional software is often cheaper and more reliable.',
    verdicts: {
      ai_needed: 'Needs AI',
      ai_optional: 'AI can help; a simpler option may be enough',
      no_ai: 'Conventional software',
    } as Record<string, string>,
    withoutAi: 'Without AI',
    withAi: 'With AI',
    confirmHint:
      'Check the facts on this page, then confirm to see your options and what they cost.',
    confirm: 'Confirm requirements',
    confirmed: 'Requirements confirmed.',
    discuss: 'Discuss in chat',
    errors: {
      not_understood:
        "Omniop couldn't turn that into a project brief. Try saying what people will do with it.",
      not_a_project:
        'That sounds like a question rather than something to build. Ask it in the chat, or describe what you want to make.',
      ai_budget_reached: "Omniop has reached this month's AI budget. Try again next month.",
      ai_quota_reached:
        "You've reached today's limit for project analyses. It resets at midnight UTC.",
      ai_paused: 'AI is paused by the Omniop team for now. Please try again later.',
      ai_unavailable: 'AI is not available right now. Please try again later.',
      provider_busy: 'The AI provider is busy. Please try again in a moment.',
      generic: "That didn't work. Please try again.",
    } as Record<string, string>,
  },
  money: {
    show: 'Show costs in',
    rate: (rate: string, currency: string, source: string, date: string) =>
      `AI providers bill in US dollars. Converted at 1 USD = ${rate} ${currency} (${source}, ${date}).`,
  },
  costCalculator: {
    title: 'What would this cost you?',
    job: 'What people use it for',
    jobs: {
      chat_assistant: 'Answering questions in a chat',
      summarization: 'Summarising long text',
      text_generation: 'Writing text',
      translation: 'Translating',
      extraction: 'Pulling facts out of text',
      classification: 'Sorting or labelling',
      code_generation: 'Writing code',
    },
    fields: {
      people: 'People a month',
      usesPerPerson: 'Uses per person a month',
      tokensIn: 'Tokens sent each time',
      tokensOut: 'Tokens written each time',
    },
    tokensHelp:
      'Tokens are how AI models count text: 1,000 is about 750 words. The amounts are typical starting points, not measurements; change them to match yours.',
    perMonth: 'a month, estimated',
    perUse: (cost: string) => `${cost} for each use`,
    basis: (input: string, output: string) =>
      `At the listed prices: ${input} per million tokens sent, ${output} per million written.`,
    invalid: 'Enter whole numbers to see the cost.',
    disputed: "Sources disagree on this model's price, so this is the range between them.",
    unlisted: 'No source lists a full price for this model, so there is no cost to work out.',
    stress: 'What could go wrong with this bill?',
    stressDisputed: 'Sources disagree on the price, so this uses the highest one listed.',
  },
  planPrompt: {
    title: 'Building something with AI?',
    text: 'Describe it in plain words. Omniop works out which parts need AI, which models fit, and what it all costs.',
    action: 'Plan my project',
  },
  planNav: {
    label: 'Parts of this plan',
    summary: 'At a glance',
    questions: 'Questions',
    understood: 'What I understood',
    components: 'Where AI helps',
    blueprint: 'Options',
    economics: 'Costs and margins',
    twin: 'Stress test',
    prooflab: 'Test it',
    watch: 'Watch',
    handoff: 'Hand off',
    check: 'Check the code',
  },
  planSummary: {
    title: 'Your plan at a glance',
    costLabel: 'Estimated cost of the AI',
    aMonth: 'a month',
    forPeople: (people: string, assumed: boolean) =>
      `a month for ${people} people${assumed ? ' (assumed)' : ''}`,
    range: (low: string, high: string) =>
      `Expect between ${low} and ${high}, because usage is rarely known in advance.`,
    stress: 'See what a bad month could cost',
    compare: 'Choose an option. The rest of the page follows it.',
    perMonth: (usd: string) => `${usd} a month`,
    models: 'Runs on',
    noModels: 'No AI model needed',
    needAi: 'Where AI helps',
    needAiValue: (n: number, all: number) => `${n} of ${all} part${all === 1 ? '' : 's'}`,
    perPerson: 'Cost per person',
    budget: 'Your budget',
    checksTitle: 'Worth checking',
    gaps: (names: string[]) => `Not in the cost: ${names.join(', ')}. No priced option was found.`,
    stale: 'Some prices have not been re-confirmed for over a week.',
    questions: (n: number) =>
      n === 1
        ? 'Answer 1 open question to sharpen this plan'
        : `Answer ${n} open questions to sharpen this plan`,
    test: 'Test it on your examples',
    handoff: 'Hand it to your developers',
    leavesOut: 'AI models only. Add hosting, payment fees and your price under Costs and margins.',
  },
  blueprint: {
    title: 'Architecture options',
    lede: 'Ways to build it, each chosen by a stated rule over public prices and model facts. Omniop does not rank model quality.',
    confirmFirst: 'Confirm the requirements above, then Omniop can design architecture options.',
    design: 'Design architecture options',
    designing: 'Designing options…',
    regenerate: 'Design again from the latest brief',
    briefChanged: 'The requirements changed since these options were designed.',
    designedFrom: (generation: number, version: number) =>
      `Design ${generation}, from requirements v${version}.`,
    optionsLabel: 'Architecture options',
    rule: 'How this option was chosen',
    monthly: 'Monthly running cost',
    estimate: 'estimate',
    rangeNote: 'A range of half to twice the figure, because usage is rarely known in advance.',
    budgetFit: {
      within: 'Within your budget',
      may_exceed: 'May go over your budget',
      over: 'Over your budget',
    },
    budget: (
      amount: string,
      usd: string,
      rate: string | null,
      source: string | null,
      date: string | null,
    ) =>
      rate && source && date
        ? `Your budget: ${amount}, about ${usd} (${rate}, ${source}, ${date}).`
        : `Your budget: ${amount}.`,
    component: 'Part',
    choice: 'Choice',
    why: 'Why',
    cost: 'Monthly cost',
    noAiSpend: 'No AI spend',
    notEstimated: 'Not estimated',
    conventional: 'Conventional software',
    gap: 'No priced option yet',
    stale: 'Price not re-confirmed recently',
    assumptions: 'What the estimate assumes',
    origins: {
      stated: 'you said',
      answered: 'you answered',
      edited: 'you edited',
      assumed: 'assumed',
    } as Record<string, string>,
    diagramTitle: 'How the parts connect',
    diagramLabel: 'Diagram of the app, its parts, the models they use and who bills for them',
    connections: 'Connections',
    edge: {
      depends_on: (from: string, to: string) => `${from} includes ${to}`,
      calls: (from: string, to: string) => `${from} uses ${to}`,
      costs_through: (from: string, to: string) => `${from} is billed by ${to}`,
    },
    errors: {
      not_confirmed: 'Confirm the requirements first.',
      generic: "That didn't work. Please try again.",
    } as Record<string, string>,
  },
  economics: {
    title: 'Running costs and margins',
    lede: 'What each option costs to run as more people use it, and what you keep at your price. Every figure is calculated exactly from the numbers shown; nothing is guessed.',
    option: 'Architecture option',
    figuresTitle: 'Your figures',
    figuresLede:
      'Omniop has no sourced prices for hosting or payment providers, so enter yours. Anything left at 0 is not included.',
    fields: {
      pricePerCustomer: (c: string) => `Price per paying customer each month (${c})`,
      payingPercent: () => 'People who pay (%)',
      paymentFeePercent: () => 'Payment fee (%)',
      paymentFeeFixed: (c: string) => `Payment fee per payment (${c})`,
      hostingMonthly: (c: string) => `Hosting and database each month (${c})`,
      otherMonthly: (c: string) => `Other services each month (${c})`,
    },
    currency: 'Currency of your figures',
    noRate: (currency: string) =>
      `Your figures are in ${currency}, and no official exchange rate is available right now to compare AI prices with them. Please try again later.`,
    scenariosTitle: 'What if',
    scenarios: {
      double: 'Twice the usage',
      priceChange: 'AI prices change by (%)',
      cache: 'Input reused from cache (%)',
    },
    invalid:
      'Enter amounts like 19.99 and percentages from 0 to 100. Showing your last valid figures.',
    save: 'Save figures',
    saved: 'Saved.',
    saveFailed: "Your figures couldn't be saved. Please try again.",
    tableCaption: 'Monthly running cost and margin by number of people',
    people: (n: string) => `${n} people`,
    rows: {
      paying: 'Paying customers',
      ai: 'AI models',
      other: 'Hosting and other services',
      fees: 'Payment fees',
      total: 'Total running cost',
      perPerson: 'Cost per person',
      revenue: 'Revenue',
      margin: 'Margin',
    },
    estimate: (currency: string) => `All figures are monthly estimates in ${currency}.`,
    uses: (n: number, origin: string) => `Assumes ${n} uses per person each month (${origin}).`,
    hostingMissing: 'Hosting is not included until you enter it.',
    breakEven: (people: string) => `You break even at about ${people} people a month.`,
    noBreakEven:
      'At this price it does not break even: each extra person costs more than they bring in.',
    noPrice: 'Enter your price to see when it breaks even.',
    needOptions: 'Design architecture options above to see their running costs.',
  },
  twin: {
    title: 'ChronoTwin: stress-test the bill',
    lede: 'Your plan assumes every use is one clean call. Real apps resend conversations, retry and attract heavy users. ChronoTwin plays your plan through 10,000 possible months, so you meet the bad one here first.',
    nothing: 'This option uses no priced AI model, so there is no bill to test.',
    loadFailed: "The stress test couldn't be loaded. Please refresh the page.",
    verdict: (plan: string, bad: string, times: number) =>
      times >= 1.5
        ? `Your plan says ${plan} a month. One month in ten could cost more than ${bad}: ${times >= 10 ? Math.round(times) : times.toFixed(1)} times the plan.`
        : times >= 1.05
          ? `Your plan says ${plan} a month. Even a bad month stays close to it: one in ten could cost more than ${bad}.`
          : `Your plan says ${plan} a month, and a bad month should cost no more than about that.`,
    figures: {
      normal: { label: 'A normal month', help: 'Half of all months cost less.' },
      bad: { label: 'A bad month', help: 'One month in 10 costs more.' },
      veryBad: { label: 'A very bad month', help: 'One month in 100 costs more.' },
    },
    overBudget: (percent: number, budget: string) =>
      percent === 0
        ? `None of these months goes over your budget of ${budget}.`
        : `${percent} in 100 of these months go over your budget of ${budget}.`,
    months: {
      title: '10,000 simulated months, from cheapest to dearest',
      hint: 'Taller bars are more likely months. Point at one to read it.',
      bar: (months: string, from: string, to: string) =>
        `${months} of 10,000 months cost between ${from} and ${to}.`,
      summary: (normal: string, bad: string) =>
        `Chart of simulated months. Half cost less than ${normal}, and one in ten costs more than ${bad}.`,
      plan: 'Your plan',
      budget: 'Your budget',
      orMore: (amount: string) => `${amount} or more`,
      legend: 'Bad months: the dearest 1 in 10',
    },
    drivers: {
      title: 'What pushes the bill up',
      lede: 'What each one adds to a month when it alone goes badly.',
      names: {
        demandPercent: 'More use than planned',
        messages: 'Long conversations, sent again with every message',
        steps: 'More AI calls to finish one use',
        redoPercent: 'Answers asked for again',
        lengthPercent: 'Longer questions and answers',
        stuckPer10k: 'Uses stuck in a loop',
        heavyPercent: 'A few very heavy users',
      },
      everyday: (names: string[]) =>
        `Even an ordinary month costs more than the plan because of: ${names.join('; ')}.`,
    },
    limits: {
      title: 'Limits worth building in',
      lede: 'Switch one on to see what it takes off a bad month. The biggest saving comes first.',
      wouldSave: (amount: string) => `Would save ${amount}`,
      saving: (amount: string) => `Saves ${amount}`,
      savesNothing: 'No extra saving',
      best: 'Switch on the best mix',
      none: 'Switch all off',
      together: (before: string, after: string) =>
        `With these limits a bad month goes from ${before} to ${after}.`,
      cap: (currency: string) => `Stop all AI calls at this much a month (${currency})`,
      capNote:
        'The last line of defence: AI features stop until the next month. Empty means no stop.',
      capHit: (percent: number, day: number | null) =>
        percent === 0
          ? 'None of the simulated months reaches this.'
          : `${percent} in 100 months reach this${day === null ? '' : `. In a bad month AI features would stop around day ${day}`}.`,
      guards: {
        maxSteps: {
          label: (n: number) => `At most ${n} AI ${n === 1 ? 'call' : 'calls'} to finish one use`,
          note: 'Stops loops. A hard task may end unfinished, so say so to the person.',
          field: 'Most AI calls for one use',
        },
        maxRedo: {
          label: (n: number) =>
            n === 0
              ? 'Never ask again for an unusable answer'
              : `Ask again at most ${n} ${n === 1 ? 'time' : 'times'}`,
          note: 'After that, show a clear error instead of paying again.',
          field: 'Most times to ask again',
        },
        maxHistory: {
          label: (n: number) =>
            n === 0
              ? 'Send no earlier messages'
              : `Send only the last ${n} earlier ${n === 1 ? 'message' : 'messages'}`,
          note: 'The AI forgets what came before that, unless you keep a short summary.',
          field: 'Most earlier messages to send',
        },
        cachePercent: {
          label: (n: number) => `Reuse ${n}% of repeated text from the provider's cache`,
          note: 'Keep fixed instructions first and unchanged. Some providers charge to fill the cache; that is not included.',
          field: 'Share of repeated text reused (%)',
        },
        maxAnswerTokens: {
          label: (n: number) =>
            `Answers of at most ${n.toLocaleString('en')} tokens (about ${Math.round(n * 0.75).toLocaleString('en')} words)`,
          note: 'Longer answers are cut off, so ask for short ones too.',
          field: 'Longest answer in tokens',
        },
        dailyUses: {
          label: (n: number) => `At most ${n.toLocaleString('en')} uses a day for each person`,
          note: 'Holds back heavy users and misuse. Most people never notice.',
          field: 'Most uses a day for each person',
        },
      },
    },
    behaviour: {
      title: 'How your app behaves',
      lede: "These start as Omniop's assumptions, not measurements. Change them to what you expect, or to what you have seen.",
      usual: 'Usually',
      worst: 'Bad month',
      factors: {
        demandPercent: {
          label: 'Use, compared with the plan (%)',
          help: '100 is exactly as planned.',
        },
        messages: {
          label: 'Messages in one conversation',
          help: 'Each message sends the earlier ones again.',
        },
        steps: {
          label: 'AI calls to finish one use',
          help: 'More than 1 when the AI looks things up or uses tools.',
        },
        redoPercent: {
          label: 'Answers asked for again (%)',
          help: 'Unusable, cut off, or the person pressed try again.',
        },
        lengthPercent: {
          label: 'Length of text, compared with the plan (%)',
          help: 'Both what is sent and what is written.',
        },
        stuckPer10k: {
          label: 'Uses stuck in a loop, out of 10,000',
          help: 'The AI keeps calling itself until something stops it.',
        },
        heavyPercent: {
          label: 'Very heavy users (%)',
          help: 'People who use it 20 times more than planned.',
        },
      },
      fixed: (a: {
        messageTokens: number;
        stepTokens: number;
        fixedPercent: number;
        stuckSteps: number;
      }) => [
        `An earlier chat message is counted as ${a.messageTokens} tokens (about 75 words), plus its answer.`,
        `Each extra AI call reads ${a.stepTokens} more tokens than the one before.`,
        `${a.fixedPercent}% of what a call sends is taken to be the same every time.`,
        `Without a limit, a stuck use makes ${a.stuckSteps} AI calls.`,
      ],
    },
    year: {
      title: 'The next 12 months',
      growth: { usual: 'Growth a month, usually (%)', worst: 'Growth a month, at most (%)' },
      month: (month: number, usual: string, bad: string, people: string) =>
        `Month ${month}: usually ${usual} for about ${people} people. One case in ten is above ${bad}.`,
      summary: (first: string, last: string, bad: string) =>
        `Chart of twelve months. The usual cost goes from ${first} to ${last}; one case in ten ends above ${bad}.`,
      budget: (amount: string) => `Your budget, ${amount}`,
      first: 'Month 1',
      last: 'Month 12',
      usualKey: 'Usual cost',
      rangeKey: '8 cases in 10',
      table: 'See the numbers',
      columns: { month: 'Month', people: 'People', usual: 'Usually', bad: 'Bad case' },
      total: (amount: string) => `The whole year usually comes to ${amount}.`,
      crosses: (usual: number | null, bad: number | null) =>
        usual === null && bad === null
          ? 'It stays within your budget all year.'
          : usual === null
            ? `It usually stays within your budget; in a bad case it goes over from month ${bad}.`
            : usual === bad
              ? `It goes over your budget from month ${usual}.`
              : `It usually goes over your budget from month ${usual}, and in a bad case from month ${bad}.`,
    },
    traffic: {
      title: 'Your busiest minute',
      lede: "AI providers refuse calls above a limit each minute. Omniop has no source for your account's limits: copy them from your provider's console.",
      spike: 'How busy',
      spikes: [
        { times: 1, label: 'An ordinary day' },
        { times: 5, label: 'Launch day: 5 times as busy' },
        { times: 20, label: 'A post goes viral: 20 times' },
        { times: 100, label: 'Everyone at once: 100 times' },
      ],
      peak: "Share of a day's use in its busiest hour (%)",
      load: (requests: string, tokens: string, busiest: string) =>
        `In the busiest hour: about ${requests} AI calls and ${tokens} tokens a minute. The very busiest minute may need ${busiest} calls.`,
      fields: {
        requestsPerMinute: 'Your limit: calls a minute',
        tokensPerMinute: 'Your limit: tokens a minute',
      },
      status: {
        unknown: () => 'Enter a limit to see whether it is enough.',
        ok: (_: number, people: string) =>
          `Enough, even in the busiest minute. These limits carry about ${people} people a month this busy.`,
        tight: (_: number, people: string) =>
          `Enough on average, but some minutes go over: wait and try again when that happens. These limits carry about ${people} people a month this busy.`,
        over: (refused: number, people: string) =>
          `Not enough: about ${refused}% of calls in that hour would be refused. These limits carry about ${people} people a month this busy.`,
      },
    },
    outage: {
      title: 'If a provider goes down',
      hours: 'How long, at the busiest time of day',
      hour: (n: number) => (n === 1 ? '1 hour' : `${n} hours`),
      down: (provider: string) => `${provider} is down`,
      stops: (parts: string[], uses: string) =>
        `${parts.join(', ')} ${parts.length === 1 ? 'stops' : 'stop'} working, and about ${uses} uses fail.`,
      backup: (part: string, model: string, provider: string, extra: string) =>
        `Backup for ${part.toLowerCase()}: ${model} from ${provider}, for about ${extra} more over that time. Test it before you rely on it.`,
      noBackup:
        'None of your options uses another provider for this, so there is no backup to suggest.',
    },
    compare: {
      title: 'Your options under the same stress',
      lede: 'The cheapest plan is not always the cheapest bad month.',
      option: 'Option',
      plan: 'Plan',
      normal: 'Normal month',
      bad: 'Bad month',
    },
    save: 'Save stress test',
    saved: 'Saved. The limits go into your next developer handoff.',
    savedBefore: 'Your saved limits go into your developer handoff.',
    saveHint: 'Save it to put your limits into the developer handoff.',
    saveFailed: "The stress test couldn't be saved. Please try again.",
    leftOut: (names: string[]) =>
      `Not included, because no source lists a full price: ${names.join(', ')}.`,
    notes: [
      'A simulation from listed prices and the behaviours above, not a promise. Compare it with your first real month.',
      'AI models only: hosting and payment fees are under Costs and margins.',
    ],
  },
  copy: { copy: 'Copy', copied: 'Copied' },
  check: {
    navLink: 'Check code',
    metaTitle: 'Check your AI code',
    pageTitle: 'Check your AI code',
    title: 'ArchCompiler: check the code',
    lede: 'Find what makes AI code expensive or unsafe before it is online: loops without an end, exposed keys, retired models, instructions that break the cache.',
    planLede:
      'Is the code still what you planned? ArchCompiler reads it on your computer and compares the models and limits with this plan.',
    drop: 'Drop files or a folder here: Python, JavaScript or TypeScript.',
    chooseFiles: 'Choose files',
    chooseFolder: 'Choose a folder',
    privacy:
      'Your code stays on this computer. Only the names of the AI models in it are sent to Omniop, to look up public facts.',
    paste: 'Paste code instead',
    pastedName: 'pasted',
    language: 'Language',
    code: 'Code',
    checkPasted: 'Check this code',
    reading: (n: number) => `Reading ${n.toLocaleString('en')} ${n === 1 ? 'file' : 'files'}…`,
    nothingToRead: 'There is no Python, JavaScript or TypeScript in what you chose.',
    failed: "The check couldn't be finished. Please try again with fewer files.",
    against: (plan: string) => `Compared with your plan: ${plan}.`,
    limits: 'Your planned limits',
    todo: 'What to do:',
    ready: 'Ready change:',
    more: (n: number) => `Show ${n} more ${n === 1 ? 'place' : 'places'}`,
    fixing: 'Fix it',
    briefHint:
      'The brief lists every place, the reason and the change. Paste it into Claude Code, Cursor or another coding tool.',
    copyBrief: 'Copy the brief for a coding tool',
    download: (path: string) => `Download the changed ${path}`,
    changes: (n: number) =>
      `${n} ${n === 1 ? 'change' : 'changes'} made. Read them before you use the file.`,
    calls: (n: number) => (n === 1 ? 'See the AI call found' : `See the ${n} AI calls found`),
    columns: { place: 'Place', library: 'Library', model: 'Model', limit: 'Longest answer' },
    elsewhere: 'Set outside this code',
    answerLimit: { set: 'Set', none: 'No limit', unseen: 'Not visible here' },
    notLookedUp:
      'The model names could not be looked up just now, so nothing here covers prices or retirement dates.',
    partly: (paths: string[]) => `These files could not be read completely: ${paths.join(', ')}.`,
    skipped: (n: number) =>
      `${n} ${n === 1 ? 'file was' : 'files were'} left out: over 1 MB, or beyond the first 3,000.`,
    noPlan: 'With a plan, Omniop also compares the code with the models and limits you chose.',
    makePlan: 'Make a plan for your product',
    everywhere: {
      title: 'Use it in your terminal, coding tool or GitHub',
      lede: 'The same check as one file that needs only Node 20 or newer. It never sends your code.',
      terminal: 'In a terminal, in your project folder',
      tool: 'For Claude Code, Cursor and other coding tools: add this to their instructions',
      toolText:
        'Before you finish a change to code that calls an AI, run `node omniop-check.mjs` and fix what it lists under "Fix this".',
      github:
        'On GitHub: save this as .github/workflows/omniop-check.yml, and findings appear on the lines of a pull request',
      plan: 'To compare with a plan, put omniop-decision.json from your build package in the project folder.',
      planHere:
        'To compare with this plan there too, approve it under Hand off and put omniop-decision.json from the build package in the project folder.',
    },
  },
  prooflab: {
    title: 'Test on your own examples',
    lede: 'See how real AI models handle your customers before you pay for one. Omniop measures what each gets right and what each answer really costs, with your own provider key.',
    modes: { label: 'Ways to test', counter: 'Play the customer', detailed: 'Detailed test' },
    counter: {
      names: ['Pip', 'Juno', 'Moss'],
      hello: ['First day! Go easy on me.', 'Hm? Oh. Hello.', 'Good morning, and welcome!'],
      title: 'Three strangers want to run your counter.',
      lede: "You're the customer. Ask them anything, and catch them when they're wrong.",
      soundOn: 'Sound on',
      soundOff: 'Sound off',
      wall: 'What you have taught them',
      takeDown: (note: string) => `Take down the note: ${note}`,
      says: (name: string) => `${name} says`,
      thinking: (name: string) => `${name} is thinking`,
      theyThink: "They're thinking…",
      tryingAgain: (names: string) => `${names} read the note. Trying again…`,
      steppingIn: (name: string) => `${name} is trying again…`,
      judge: "Tap anything that's wrong. What you leave alone counts as right.",
      judgeMore: 'Tap anything still wrong, ask something harder, or decide who gets the job.',
      wrong: "That's wrong",
      stillWrong: "That's still wrong",
      /** A button's own words first, then whose answer it is, for people who listen to the page. */
      whose: (words: string, name: string) => `${words}: ${name}`,
      marked: 'You marked this wrong',
      change: 'Change that',
      nth: (n: number) => (n === 2 ? 'Second try' : n === 3 ? 'Third try' : `Try ${n}`),
      readAll: 'Read all of it',
      readLess: 'Show less',
      first: 'Say something a customer would…',
      next: 'Ask something harder…',
      slip: 'What the customer says',
      ring: 'Ring',
      ideas: 'Give me ideas',
      ideasWorking: 'Thinking of customers…',
      ideasFailed: 'No ideas just now. Ask what your own customers ask you.',
      fresh: 'Each question is a new customer: they do not remember the last one.',
      finish: "I've heard enough. Who gets the job?",
      restart: 'Start over',
      restartSure: 'Sure? This round is thrown away',
      spent: (usd: string, limit: string) => `${usd} spent of this round's ${limit} limit`,
      allow: (usd: string) => `Allow ${usd} more`,
      why: (name: string) => `What did ${name} get wrong?`,
      reasons: {
        fact: "That's not true, or not safe",
        long: 'Talks too much',
        cold: 'Not kind enough',
        only: 'Just mark it wrong',
      },
      rules: { long: 'Keep it short', cold: 'Be kind first' },
      fine: 'Actually, it was fine',
      noteTitle: 'Write it on a note. They all read it.',
      noteField: 'What they should know',
      noteHint: "Say what's true, like: We're closed on Mondays",
      pin: 'Pin it up',
      alsoWrong: 'Who else got it wrong?',
      back: 'Never mind',
      key: {
        title: 'They need a key to answer for real.',
        body: (limit: string) =>
          `Add your own key for one AI provider. Each answer usually costs a fraction of a cent to a few cents, billed to your provider account, and this round stops at ${limit}.`,
        more: 'Your key reaches fewer than two models with a known price. Add a key for another provider.',
        later: 'Not now',
      },
      failed: {
        auth: 'The provider refused your key for this.',
        missing_key: 'The key for this one is gone.',
        rate_limited: 'The provider says: too many requests right now.',
        unavailable: 'The provider is not answering right now.',
        timeout: 'That took too long.',
        declined: 'Declined to answer.',
        cut_off: 'Ran out of room before saying anything.',
        interrupted: 'Got interrupted.',
        generic: 'Could not answer.',
      } as Record<string, string>,
      noShow: 'No answer counts as not right.',
      retry: 'Try again',
      announce: {
        answered: 'Everyone has answered.',
        again: 'They tried again.',
      },
      errors: {
        network_error: 'The connection dropped. Check it, then try again.',
        http_429: 'That was a lot at once. Wait a minute, then try again.',
        generic: 'That did not work. Try again in a moment.',
      } as Record<string, string>,
      reveal: {
        gets: (name: string) => `${name} gets the job.`,
        nobody: 'Nobody gets the job yet.',
        nobodyWhy:
          'None of them got anything right. Teach them a note or two, or try other models in the detailed test.',
        cheapest: "And it's the cheapest one.",
        cheapestTaught: "And it's the cheapest one. It just needed you to teach it.",
        middle: "You don't need the priciest one.",
        priciest: 'The priciest one earned it.',
        direction: (n: number) => `Based on ${n} questions, so a direction, not a guarantee.`,
        was: (name: string) => `${name} was`,
        ranks: { cheapest: 'the cheapest', middle: 'the middle one', priciest: 'the priciest' },
        monthly: (calls: string) => `a month for ${calls} answers`,
        noPrice: 'No answer to price',
        firstTime: (n: number, total: number) => `${n} of ${total} right first time`,
        atEnd: (n: number, total: number) => `${n} of ${total} right at the end`,
        how: (planned: boolean) =>
          `Monthly cost: what these answers really cost on average, times ${planned ? "your plan's answers a month" : 'an example month (your plan has no audience yet)'}. Longer questions and answers cost more.`,
        hire: (name: string) => `Hire ${name}, notes and all`,
        keeping: "Saved with your project's instructions and examples.",
        details: 'See every answer side by side',
      },
    },
    keys: {
      title: 'Your provider keys',
      lede: 'Calls are billed to your provider account. Keys are encrypted, checked with a free request, and never shown again.',
      provider: 'Provider',
      providers: { google: 'Google Gemini', anthropic: 'Anthropic', openai: 'OpenAI' } as Record<
        string,
        string
      >,
      key: 'API key',
      save: 'Check and save key',
      checking: 'Checking your key…',
      saved: 'Key saved.',
      remove: (label: string) => `Remove ${label}`,
      added: (date: string) => `Added ${date}`,
      lastUsed: (date: string) => `last used ${date}`,
      neverUsed: 'not used yet',
      none: 'No keys yet.',
      unavailable: 'Adding keys is not set up on this server yet.',
      errors: {
        key_rejected: 'The provider did not accept this key.',
        keys_unavailable: 'Adding keys is not set up on this server yet.',
        generic: "That didn't work. Please try again.",
      } as Record<string, string>,
    },
    cases: {
      title: 'Your examples',
      lede: 'Up to 20 examples, each with how to check the answer. They stay private and are sent only to the models you run.',
      instructions: 'Instructions for every example (optional)',
      maxTokens: 'Longest answer allowed (tokens)',
      input: 'Example',
      check: 'How to check the answer',
      checks: {
        exact: 'Exact answer',
        contains: 'Must contain',
        json: 'JSON with fields',
        review: "I'll review it myself",
      } as Record<string, string>,
      expected: 'Expected answer',
      mustInclude: 'Must include (separate with commas)',
      mustNotInclude: 'Must not include (separate with commas)',
      fields: 'Required fields (separate with commas)',
      add: 'Add an example',
      remove: (n: number) => `Remove example ${n}`,
      save: 'Save examples',
      saved: 'Examples saved.',
      invalid: 'Each example needs text, and each check needs what to look for.',
      draft: {
        lede: "Not sure where to start? Omniop can write a few examples from your project's description for you to correct.",
        button: 'Draft examples from my project',
        working: 'Drafting examples…',
        done: 'Drafted from your project. Read each one, correct what a real user would say differently, then save.',
        failed:
          "Omniop couldn't draft examples just now. Write a few of your own, or try again later.",
      },
    },
    steps: {
      label: 'ProofLab steps',
      of: (n: number, total: number) => `Step ${n} of ${total}`,
      names: ['Examples', 'Key', 'Models', 'Results'],
      status: {
        keys: (n: number) => (n === 0 ? 'Add a key' : n === 1 ? '1 key' : `${n} keys`),
        examples: (n: number) =>
          n === 0 ? 'Not saved yet' : n === 1 ? '1 example' : `${n} examples`,
        models: (ran: boolean) => (ran ? 'Run again any time' : 'Choose and run'),
        results: (state: 'none' | 'running' | 'done') =>
          state === 'none' ? 'No run yet' : state === 'running' ? 'Running…' : 'Ready',
      },
      locked: (missing: string[]) => `Finish ${missing.map((m) => `"${m}"`).join(' and ')} first`,
      keyLede:
        'Running a test calls the models with your own provider key, so the cost goes to your provider account. Drafting examples does not need one.',
      modelsLede:
        'Pick up to 4 models to compare. Models from your plan are listed first. Before anything runs, you see the most it could cost.',
      back: 'Back',
      next: 'Continue',
      lastResults: 'See the last results',
      again: 'Change models and run again',
    },
    runs: {
      title: 'Run a test',
      resultsTitle: 'Results',
      models: 'Models to test (up to 4)',
      addModel: 'Add another model to compare',
      addModelPlaceholder: 'Choose a model…',
      noAdapter: 'Omniop cannot run this provider yet',
      needsKey: (provider: string) => `Add your ${provider} key to test this`,
      spendLimit: 'Most this run may spend (USD)',
      start: 'Run test',
      confirmText: (calls: string, usd: string) =>
        `This run makes ${calls} calls and could cost up to ${usd}, billed to your provider account. Run it?`,
      confirm: 'Yes, run it',
      notNow: 'Not now',
      cancel: 'Cancel run',
      stopping: 'Stopping after the current call…',
      progress: (done: number, total: number) => `${done} of ${total} answers in`,
      ended: {
        done: 'Finished.',
        cancelled: 'Cancelled.',
        stopped: 'Stopped early.',
        interrupted: 'Interrupted.',
      } as Record<string, string>,
      verdict: {
        title: 'What this test shows',
        best: (name: string, passed: number, total: number, perSuccess: string) =>
          `${name} did best: ${passed} of ${total} ${total === 1 ? 'answer' : 'answers'} correct, at ${perSuccess} per correct answer.`,
        cheaper: (name: string, passed: number, total: number, perSuccess: string) =>
          `${name} costs less (${perSuccess} per correct answer) but got ${passed} of ${total} right.`,
        none: 'None of these models answered your examples correctly. Check that each example says what a good answer is, or try other models.',
        review: (count: number) =>
          `Mark the ${count === 1 ? 'answer' : `${count} answers`} waiting for your review below to see which model did best.`,
        small:
          'A few examples show a direction, not a guarantee: add more like your real traffic before you decide.',
      },
      use: {
        button: (name: string) => `Use ${name} in my plan`,
        working: 'Adding it to your plan…',
        removing: 'Taking it out of your plan…',
        done: (name: string) =>
          `Done. Your plan now starts with "Tested on your examples", using ${name}, with its costs.`,
        removed: 'Removed. Your plan is back to its usual options.',
        inPlan: (name: string) =>
          `${name} is in your plan, as the option "Tested on your examples".`,
        remove: 'Remove from my plan',
        replaces: (name: string, date: string) =>
          `Your plan uses ${name} now, tested on ${date}. Choosing this replaces it.`,
        errors: {
          quota_reached:
            'You have reached today’s limit for redesigning plans. Try again tomorrow.',
          needs_review: 'Mark the answers waiting for your review first.',
          does_not_fit:
            'The catalogue does not confirm that this model can do everything your plan needs, so your plan was not changed.',
          generic: 'That did not work. Try again in a moment.',
        } as Record<string, string>,
      },
      advice: {
        title: 'When answers go wrong',
        lede: (wrong: number, total: number) =>
          `${total === 1 ? 'Your example' : `${wrong} of your ${total} examples`} got a wrong answer. A clearer instruction often fixes this, and can let a cheaper model pass.`,
        ask: 'Suggest a clearer instruction',
        asking: 'Asking for a suggestion…',
        how: (model: string, provider: string) =>
          `${model} reads your instruction and up to 5 wrong answers, using your ${provider} key, and suggests a new instruction. It usually costs about a cent or less. Nothing changes until you save.`,
        rerun: (n: number) =>
          n === 1 ? 'Re-run the wrong example' : `Re-run the ${n} wrong examples`,
        from: (model: string) => `${model} suggests:`,
        field: 'New instruction (edit it as you like)',
        cost: (usd: string, shown: number) =>
          `This suggestion cost USD ${Number(Number(usd).toPrecision(2))} on your key and was based on ${shown === 1 ? '1 wrong answer' : `${shown} wrong answers`}.`,
        save: (n: number) =>
          n === 1
            ? 'Save it and re-run the wrong example'
            : `Save it and re-run the ${n} wrong examples`,
        saving: 'Saving…',
        discard: 'Discard',
        errors: {
          missing_key: 'Add your key for this provider again, then try once more.',
          keys_unavailable: 'Adding keys is not set up on this server yet.',
          provider_failed: 'The provider returned an error. Try again in a moment.',
          advice_unusable:
            'The model did not give a usable suggestion. Try again, or edit the instruction yourself.',
          too_costly: 'This model costs too much to ask for a suggestion.',
          nothing_wrong: 'No answer is marked wrong any more.',
          generic: "That didn't work. Please try again.",
        } as Record<string, string>,
        partial: (n: number, total: number) =>
          `This run tested ${n} of your ${total} examples, so it is not a full comparison. Run all of them before you choose a model.`,
        runAll: 'Run all examples',
      },
      judge: {
        title: 'Let AI suggest the remaining marks',
        markFirst: (own: number, need: number) =>
          `Mark ${need} answers yourself below first (${own} of ${need} done). Omniop then checks how often an AI agrees with you before it suggests the rest.`,
        ready: (n: number) =>
          `${n === 1 ? '1 answer still needs' : `${n} answers still need`} a mark. An AI can suggest ${n === 1 ? 'it' : 'them'}, and also marks the ones you did, without seeing your marks, to show how often it agrees with you.`,
        criteria: 'What makes an answer good?',
        placeholder: 'For example: polite, says sorry, and gives the refund date',
        model: 'AI that suggests the marks',
        ask: 'Suggest marks',
        asking: 'Reading the answers…',
        how: (model: string, provider: string) =>
          `${model} reads these examples and answers with your ${provider} key, up to 20 answers at a time. It usually costs a few cents or less. It can be wrong, and may favour its own answers, so nothing counts until you accept it.`,
        agreed: (model: string, agreed: number, compared: number) =>
          `${model} agreed with you on ${agreed} of the ${compared} answers you marked.`,
        trusted: 'Read its suggestions, then accept the ones you agree with.',
        distrusted:
          'That is too often different from you to accept them all at once. Say more clearly what a good answer is, or check each one.',
        of: (model: string, n: number) => `${model}, example ${n}`,
        pass: 'Suggests correct.',
        fail: 'Suggests wrong.',
        accept: 'Accept',
        acceptFor: (model: string, n: number) => `Accept the suggestion for ${model}, example ${n}`,
        acceptAll: (n: number) => `Accept all ${n}`,
        accepting: 'Saving the marks…',
        discard: 'Discard suggestions',
        cost: (usd: string) =>
          `These suggestions cost USD ${Number(Number(usd).toPrecision(2))} on your key.`,
        errors: {
          missing_key: 'Add your key for this provider again, then try once more.',
          keys_unavailable: 'Adding keys is not set up on this server yet.',
          provider_failed: 'The provider returned an error. Try again in a moment.',
          judge_unusable:
            'The model did not give usable marks. Try again, choose another model, or mark them yourself.',
          too_long: 'These answers are too long for an AI to mark fairly. Mark them yourself.',
          too_costly: 'This model costs too much to mark answers. Choose another one.',
          mark_first: 'Mark 3 answers yourself first.',
          nothing_to_mark: 'Every answer is already marked.',
          generic: "That didn't work. Please try again.",
        } as Record<string, string>,
      },
      history: {
        title: (n: number) => `Your tests so far (${n})`,
        fair: 'See whether a change helped. Scores compare fairly only when the examples are the same.',
        examples: (n: number) => (n === 1 ? '1 example' : `${n} examples`),
        latest: 'latest',
        ended: {
          running: 'running',
          cancelled: 'cancelled',
          stopped: 'stopped early',
          interrupted: 'interrupted',
        } as Record<string, string>,
        score: (model: string, passed: number, total: number, review: number) =>
          `${model}: ${passed} of ${total} correct${review > 0 ? `, ${review} not marked yet` : ''}`,
        open: 'Open',
        openFor: (date: string) => `Open the test of ${date}`,
        shown: 'Shown below',
        older: (date: string) => `You are looking at an earlier test, from ${date}.`,
        back: 'Back to the latest',
      },
      board: {
        label: 'Scoreboard',
        asking: (model: string, n: number, total: number) =>
          `Asking ${model} example ${n} of ${total}…`,
        stopping: 'Finishing the current answer…',
        ahead: (model: string, correct: number) => `${model} is ahead with ${correct} correct.`,
        tally: (correct: number, answered: number, total: number) =>
          `${correct} correct of ${answered} answered (${total === 1 ? '1 example' : `${total} examples`})`,
        legend: '✓ correct · ✕ wrong · ? needs your review · ! error · – not run',
      },
      scale: {
        title: 'What it would cost you each month',
        planned: (calls: string, people: string, uses: string, assumed: boolean) =>
          `Your plan expects ${calls} uses a month: ${people} people, ${uses} uses each${assumed ? ' (partly Omniop’s assumption; correct it in your project’s answers)' : ''}.`,
        noPlan: (calls: string) =>
          `Your plan does not say how many people will use it, so this starts at ${calls} uses a month.`,
        uses: 'Uses a month',
        fromPlan: (calls: string) => `${calls} (your plan)`,
        bestCosts: (name: string, usd: string, calls: string) =>
          `At ${calls} uses a month, ${name} would cost about ${usd}.`,
        cheaperCosts: (name: string, usd: string, times: number, moreWrong: string) =>
          `${name} would cost about ${usd}, ${times} times less, with about ${moreWrong} more wrong answers a month.`,
        caption: 'Monthly cost and wrong answers by model',
        monthly: 'A month',
        wrong: 'Wrong answers a month',
        wrongOf: (wrong: string, calls: string) =>
          wrong === '0'
            ? 'none in this test'
            : wrong === calls
              ? 'all of them'
              : `about ${wrong} of ${calls}`,
        how: 'Estimated from this run: each use costs what your examples cost on average, and goes wrong as often as it did here. Longer real inputs cost more, and a few examples are a rough guide.',
      },
      summaryCaption: 'Results by model',
      columns: {
        model: 'Model',
        passed: 'Passed',
        latency: 'Typical time',
        tokens: 'Tokens in / out',
        cost: 'Measured cost',
        perSuccess: 'Cost per correct answer',
      },
      passedOf: (passed: number, total: number) => `${passed} of ${total}`,
      nonePassed: 'none passed',
      measured: 'Measured in this run, at catalog prices for the tokens your provider reported.',
      catalog: (input: string, output: string) =>
        `Catalog price: USD ${input} in / USD ${output} out per million tokens`,
      spent: (spent: string, limit: string) => `Spent ${spent} of your ${limit} limit.`,
      answers: 'Answers side by side',
      example: (n: number) => `Example ${n}`,
      correctOf: (correct: number, total: number) => `${correct} of ${total} models correct`,
      expected: {
        exact: (value: string) => `Expected answer: ${value}`,
        includes: (phrases: string) => `Must include: ${phrases}.`,
        excludes: (phrases: string) => `Must not include: ${phrases}.`,
        json: (fields: string) =>
          fields ? `Must be JSON with these fields: ${fields}` : 'Must be valid JSON',
        review: 'You decide whether each answer is good.',
      },
      filter: {
        label: 'Which examples to show',
        all: (n: number) => `All examples (${n})`,
        differ: (n: number) => `Where models differ (${n})`,
        review: (n: number) => `Needs your review (${n})`,
      },
      markedByYou: 'Marked by you',
      markFor: (action: string, model: string, example: number) =>
        `${action}: ${model}, example ${example}`,
      emptyAnswer: 'The model returned an empty answer.',
      waiting: 'Waiting for this answer…',
      verdicts: { pass: 'Correct', fail: 'Wrong', review: 'Needs your review' },
      markCorrect: 'Mark correct',
      markWrong: 'Mark wrong',
      failedCall: (kind: string) => `The provider returned an error (${kind}).`,
      skipped: 'Not run',
      errors: {
        no_task_set: 'Save your examples first.',
        missing_key: 'Add a key for every provider you test.',
        unpriced_model:
          'One of these models has no usable catalog price, so its cost could not be measured.',
        over_limits:
          'This run is over the limits (20 examples, 4 models, 80 calls, your spend limit).',
        run_in_progress: 'Another test is still running. Wait for it or cancel it.',
        generic: "That didn't work. Please try again.",
      } as Record<string, string>,
    },
  },
  watch: {
    title: 'Watch for changes',
    lede: 'Omniop re-checks the models of one option every day and tells you only about changes that affect it: prices, availability and what they do to your cost.',
    choose: 'Option to watch',
    start: 'Watch this option',
    watching: (title: string, since: string) => `Watching "${title}" since ${since}.`,
    checked: (when: string) => `Last checked ${when}.`,
    notChecked: 'Not checked yet; this happens after the next daily catalog update, or now.',
    check: 'Check now',
    keep: 'Keep the new prices',
    stop: 'Stop watching',
    noChanges: 'No changes affect this option.',
    cost: (before: string, after: string) =>
      `Monthly AI cost: ${before} at the saved prices, ${after} at today's.`,
    costUnknown: (before: string) =>
      `Monthly AI cost: ${before} at the saved prices; today's cannot be estimated because a price is unknown.`,
    describe: (c: {
      kind: string;
      displayName: string;
      field?: string | undefined;
      before?: string | null | undefined;
      after?: string | null | undefined;
    }) => {
      const which = c.field === 'output' ? 'output' : 'input';
      switch (c.kind) {
        case 'price_up':
          return `${c.displayName}: the ${which} price went up from USD ${c.before} to USD ${c.after} per million tokens.`;
        case 'price_down':
          return `${c.displayName}: the ${which} price went down from USD ${c.before} to USD ${c.after} per million tokens.`;
        case 'price_unconfirmed':
          return `${c.displayName}: the ${which} price can no longer be confirmed (sources disagree or it was removed).`;
        case 'retiring':
          return `${c.displayName} is set to retire on ${c.after}.`;
        case 'retired':
          return `${c.displayName} has been retired.`;
        default:
          return `${c.displayName} is no longer in the catalog.`;
      }
    },
    affects: (parts: string[]) => `Affects: ${parts.join(', ')}.`,
    stillWorks: 'Still works: yes.',
    stopsWorking: 'Still works: no. Plan a replacement.',
    todayPick: (model: string, cost: string) =>
      `Today the same rule would pick ${model} (${cost} a month).`,
    todaySame: 'Today the same rule still picks this model.',
    todayNone: 'No priced model meets this need today.',
    tryInProofLab: 'Test the alternative on your examples',
    redesign: 'To compare every option again, use "Design architecture options" above.',
    earlier: 'Earlier changes',
    errors: { generic: "That didn't work. Please try again." } as Record<string, string>,
  },
  handoff: {
    title: 'Hand off to build',
    lede: 'Approve one option to get a package your developers and AI coding tools can build from: the decision and its evidence, requirements, architecture, plan, costs and tests. Anything Omniop does not know is marked "To decide".',
    choose: 'Option to approve',
    approve: 'Approve and create the package',
    approving: 'Creating the package…',
    versions: 'Versions',
    versionLine: (version: number, option: string, who: string, when: string) =>
      `Version ${version} · "${option}" · approved by ${who} on ${when}`,
    file: 'File',
    downloadZip: 'Download all files (.zip)',
    downloadJson: 'Download as data (.json)',
    receipt: 'Open the printable decision receipt',
    print: 'Save as PDF or print',
    back: 'Back to the project',
    none: 'No package yet.',
    errors: {
      not_confirmed: 'Confirm the requirements first.',
      generic: "That didn't work. Please try again.",
    } as Record<string, string>,
  },
  models: {
    title: 'Models',
    navLink: 'Models',
    metaTitle: 'AI model prices and limits',
    detailTitle: (model: string, provider: string) => `${model} on ${provider}: price and limits`,
    detailDescription: (model: string, provider: string) =>
      `What ${model} costs on ${provider}, its limits and what it can do, each with its source and date.`,
    rowSources: (names: string, date: string) => `${names} · confirmed ${date}`,
    includeResellers: 'Include resellers',
    explore: 'Explore models',
    lede: 'Prices, limits and capabilities of AI models from public catalogs, each with its source and the dates it was seen. Nothing here is a ranking.',
    dataNote: 'Data: models.dev and LiteLLM (MIT licence), updated daily.',
    perMillion: 'per million tokens (about 750,000 words)',
    sources: 'Sources',
    firstSeen: (date: string) => `First seen ${date}`,
    confirmed: (date: string) => `Confirmed ${date}`,
    stale: (days: number) => `Not re-confirmed for ${days} days`,
    status: {
      verified: 'Verified',
      agreed: 'Agreed',
      'single-source': 'One source',
      disputed: 'Sources disagree',
      unknown: 'Not listed',
    },
    sourceNames: {
      'models-dev': 'models.dev',
      litellm: 'LiteLLM',
      admin: 'Checked by Omniop',
    } as Record<string, string>,
    fields: {
      input_price: 'Input price',
      output_price: 'Output price',
      cache_read_price: 'Cached input price',
      context_window: 'Context window',
      max_input_tokens: 'Most input tokens',
      max_output_tokens: 'Most output tokens',
      status: 'Catalog status',
      release_date: 'Released',
      knowledge_cutoff: 'Knowledge up to',
      input_modalities: 'Understands',
      output_modalities: 'Produces',
      tool_call: 'Can call tools',
      reasoning: 'Reasoning mode',
      open_weights: 'Open weights',
      retirement_date: 'Retires',
      maker: 'Made by',
    } as Record<string, string>,
    modalities: {
      text: 'text',
      image: 'images',
      audio: 'audio',
      video: 'video',
      pdf: 'PDFs',
      file: 'files',
    } as Record<string, string>,
    yes: 'Yes',
    no: 'No',
    freeHiddenNote: (count: number) =>
      `${count === 1 ? '1 free listing' : `${count.toLocaleString('en')} free listings`} hidden: both prices are USD 0, usually a limited or promotional tier.`,
    hiddenNote: (count: number, field: string) =>
      `${count === 1 ? '1 model' : `${count.toLocaleString('en')} models`} hidden: ${field.toLowerCase()} disputed or not listed.`,
    perMillionShort: 'per million tokens',
    groups: {
      prices: 'Prices',
      limits: 'Limits',
      capabilities: 'Capabilities',
      lifecycle: 'Lifecycle',
    },
    changes: 'What changed',
    noChanges: 'No source has changed a value since Omniop started watching.',
    seen: (from: string, to: string) => `Seen ${from} to ${to}`,
    disputedFields: (fields: string) =>
      `Sources disagree on: ${fields}. Omniop shows each source rather than guessing.`,
    differs: 'Differs',
    back: 'All models',
    compareTitle: 'Compare models',
    compareLede:
      "Side by side, with each value's status. Rows marked Differs are where the models differ.",
    notFound: "This model isn't in the registry.",
    showFilters: (active: number) => (active > 0 ? `Filters (${active} on)` : 'Filters'),
    clearFilters: 'Clear filters',
    empty: 'No models match these filters.',
    loadFailed: "Models didn't load. Reload the page to try again.",
    showing: (from: number, to: number, total: number) =>
      `${from.toLocaleString('en')}–${to.toLocaleString('en')} of ${total.toLocaleString('en')} models`,
    previous: 'Previous',
    next: 'Next',
    model: 'Model',
    compare: 'Compare',
    compareModel: (name: string) => `Compare ${name}`,
    compareCount: (n: number) => `Compare ${n} models`,
    compareLimit: 'You can compare up to four models at a time.',
    compareHint: 'Choose two to four models to compare.',
    filters: {
      title: 'Filters',
      search: 'Search by name',
      provider: 'Provider id',
      maxInputPrice: 'Highest input price (USD per million tokens)',
      maxOutputPrice: 'Highest output price (USD per million tokens)',
      minContext: 'Smallest context window',
      anyContext: 'Any size',
      inputModality: 'Must understand',
      anyModality: 'Anything',
      toolCall: 'Can call tools',
      reasoning: 'Has a reasoning mode',
      openWeights: 'Open weights only',
      includeRetired: 'Include retired models',
      excludeFree: 'Hide free (USD 0) listings',
      directOnly: 'Only from the company that made the model',
      sort: 'Sort by',
      dir: 'Order',
      /** What each direction means depends on what is sorted. */
      asc: (sort: string) =>
        sort === 'name' ? 'A to Z' : sort === 'release_date' ? 'Oldest first' : 'Low to high',
      desc: (sort: string) =>
        sort === 'name' ? 'Z to A' : sort === 'release_date' ? 'Newest first' : 'High to low',
      sorts: {
        name: 'Name',
        input_price: 'Input price',
        output_price: 'Output price',
        context_window: 'Context window',
        release_date: 'Release date',
      } as Record<string, string>,
    },
  },
  registry: {
    title: 'Model registry',
    lede: 'Prices and limits for AI models, collected daily from public catalogs. Each value keeps its source and the dates it was seen.',
    adminLink: 'Model registry',
    loadFailed: "The registry didn't load. Reload the page to try again.",
    fields: {
      input_price: 'Input price (USD per 1M tokens)',
      output_price: 'Output price (USD per 1M tokens)',
      cache_read_price: 'Cached input price (USD per 1M tokens)',
      context_window: 'Context window (tokens)',
      max_input_tokens: 'Most input tokens',
      max_output_tokens: 'Most output tokens',
      status: 'Status',
    },
    runs: {
      title: 'Latest updates',
      empty: 'No updates yet. Run the ingestion to collect data.',
      source: 'Source',
      status: 'Result',
      when: 'When',
      changes: 'What changed',
      statuses: { running: 'Running', succeeded: 'Updated', failed: 'Failed' },
      counts: {
        offerings: 'models',
        inserted: 'new values',
        confirmed: 'confirmed',
        disputesOpened: 'new disagreements',
      },
      failedBecause: 'Reason:',
    },
    disputes: {
      title: 'Sources disagree',
      lede: "When two sources give different values, nothing is guessed. Check the provider's official page and record the right value with its link.",
      empty: 'Every source agrees right now.',
      model: 'Model',
      field: 'Value',
      sources: 'What each source says',
      since: 'Since',
      resolve: 'Resolve',
      cancel: 'Cancel',
      resolved: 'Resolved. The checked value now takes precedence.',
      showing: (shown: number, total: number) => `Showing ${shown} of ${total}.`,
    },
    resolve: {
      value: 'Correct value',
      evidence: 'Link to the official page',
      note: 'Note (optional)',
      httpsOnly: 'Use a secure link that starts with https://',
      submit: 'Save checked value',
      saving: 'Saving…',
      errors: {
        invalid_value:
          "That value doesn't fit this field. Prices are numbers like 1.25; token counts are whole numbers.",
        dispute_not_open: 'Someone already resolved this one.',
        generic: "That didn't work. Please try again.",
      },
    },
  },
  status: {
    title: 'System status',
    label: 'Foundation build: internal status',
    api: { ready: 'API: ready', degraded: 'API: degraded', unreachable: 'API: unreachable' },
  },
} as const;
