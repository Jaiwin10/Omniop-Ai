/**
 * The privacy policy and terms of use, in plain words. Every statement here must match what the
 * product does (see DECISIONS.md and the privacy defaults in CLAUDE.md); change both together.
 * Drafts for a beta: a lawyer should review them before Omniop charges anyone.
 */
export type LegalSection = { heading: string; paragraphs: string[]; list?: string[] };
export type LegalDocument = {
  title: string;
  updated: string;
  intro: string;
  sections: LegalSection[];
};

export const LEGAL_UPDATED = '10 December 2026';

export const privacyPolicy: LegalDocument = {
  title: 'Privacy policy',
  updated: LEGAL_UPDATED,
  intro:
    'Omniop helps you plan what to build with AI and what it will cost. This page explains, in plain words, what we keep about you, why, and what you can do about it.',
  sections: [
    {
      heading: 'What we keep',
      paragraphs: ['Only what Omniop needs to work:'],
      list: [
        'Your email address and name, to sign you in.',
        'Your sign-in sessions, with the device and network address they came from, so you can see and end them.',
        'What you create: project descriptions, answers, designs, cost figures, chats, test examples, hand-off packages and feedback you send.',
        'Provider API keys you add for testing, stored encrypted. We never show them again, and they are never logged or included in exports.',
        'Access keys you make for your coding tools: their names, when they were made and last used, and a one-way fingerprint of each key (never the key itself, which only you see, once).',
        'How much AI each account used (amounts and dates, never what was written), to keep within spending limits.',
        'If you join the waitlist: your email address.',
      ],
    },
    {
      heading: 'What we never do',
      paragraphs: [],
      list: [
        'Your data is never used to train AI models, by us or by the AI providers we use.',
        'We never sell your data or show you ads.',
        'We never put the contents of your messages, keys or passwords in our server logs.',
      ],
    },
    {
      heading: 'Learning from how Omniop is used',
      paragraphs: [
        'There is one optional setting, "Help improve Omniop with how I use it". It is off unless you turn it on in your account. If you turn it on, we may learn from how features are used, never from what you write.',
      ],
    },
    {
      heading: 'Who else handles your data',
      paragraphs: [
        'We use a small number of services to run Omniop. Each one only gets what it needs:',
      ],
      list: [
        'Render, which hosts the website and servers.',
        'Neon, which hosts the database.',
        'Resend, which sends sign-in codes and invitation emails.',
        "Google (Gemini API, paid tier), which answers chats and reads project descriptions. Under Google's paid terms it does not use this to improve its products.",
        'The AI provider of a key you add for testing (Google, Anthropic or OpenAI). Your test examples go to that provider under your own account and its terms.',
      ],
    },
    {
      heading: 'How long we keep it',
      paragraphs: [],
      list: [
        'Your account and everything in it: until you delete it.',
        'Server logs: up to 30 days.',
        'Sign-in codes: 5 minutes.',
        "Waitlist emails: until you're invited or ask us to remove yours.",
        "After you delete your account, copies can remain in our database provider's backups for a short time, until those backups expire.",
      ],
    },
    {
      heading: 'Your choices',
      paragraphs: [
        'In your account you can download everything Omniop stores about you, change the setting above, sign out of other devices, or delete your account and everything in it. Deleting cannot be undone.',
      ],
    },
    {
      heading: 'Cookies and storage',
      paragraphs: [
        'We use one cookie to keep you signed in. Your browser also remembers your light or dark theme and, when you are signed out, the text you were writing. There are no advertising or tracking cookies.',
      ],
    },
    {
      heading: 'Where your data is',
      paragraphs: [
        'Our hosting and database providers may store data in a country other than yours. They protect it with encryption in transit and access controls.',
      ],
    },
    {
      heading: 'Changes and contact',
      paragraphs: [
        'If we change this policy we will update the date above, and tell you in Omniop before a change that affects how your data is used.',
        'Questions or requests: use the Feedback button once signed in, or the contact address below.',
      ],
    },
  ],
};

export const termsOfUse: LegalDocument = {
  title: 'Terms of use',
  updated: LEGAL_UPDATED,
  intro:
    'These terms are the agreement between you and Omniop when you use it. Omniop is in beta: it is free for now, and parts of it will change.',
  sections: [
    {
      heading: 'Using Omniop',
      paragraphs: [
        'You need to be an adult (18, or the age of adulthood where you live) to create an account. Keep your email account secure: anyone who can read it can sign in as you.',
      ],
    },
    {
      heading: 'Estimates, not promises',
      paragraphs: [
        'Omniop gives recommendations and cost estimates based on public prices and facts, each with its source and date. Prices change, providers make mistakes and our data can be out of date or disputed. Check important decisions yourself; Omniop is not financial, legal or professional advice.',
      ],
    },
    {
      heading: 'Your content',
      paragraphs: [
        'What you write and create in Omniop stays yours. You give us permission to store and process it only to run Omniop for you. You are responsible for having the right to use anything you add, such as examples for testing.',
      ],
    },
    {
      heading: 'Your API keys and bills',
      paragraphs: [
        "When you add your own provider key, tests run on your provider account and that provider bills you. Omniop shows the expected cost before a test and stops at the limit you set, but the provider's bill is between you and them.",
      ],
    },
    {
      heading: 'Fair use',
      paragraphs: ['Please do not:'],
      list: [
        'break the law or use Omniop to harm others;',
        'try to get around limits, access other accounts or attack the service;',
        'resell or copy Omniop, or scrape it automatically.',
      ],
    },
    {
      heading: 'Limits and pauses',
      paragraphs: [
        'Free use has daily limits, and AI features can pause when the monthly AI budget is reached. We may suspend accounts that break these terms.',
      ],
    },
    {
      heading: 'No guarantees',
      paragraphs: [
        'Omniop is provided as it is, without guarantees that it will always be available or error-free. As far as the law allows, we are not responsible for indirect losses, or for decisions you make based on its estimates.',
      ],
    },
    {
      heading: 'Ending',
      paragraphs: [
        'You can delete your account at any time. If we close Omniop or a free feature, we will tell you in advance and give you time to download your data.',
      ],
    },
    {
      heading: 'Changes and contact',
      paragraphs: [
        'If we change these terms we will update the date above and tell you in Omniop before important changes apply. Questions: use the Feedback button once signed in, or the contact address below.',
      ],
    },
  ],
};

/**
 * The privacy policy for the AI plan in use. On Google's free Gemini plan, Google may use what is
 * sent to improve its products (and people may review it), so the policy says so (ADR-047).
 */
export function privacyPolicyFor(tier: 'free' | 'paid'): LegalDocument {
  if (tier === 'paid') return privacyPolicy;
  return {
    ...privacyPolicy,
    sections: privacyPolicy.sections.map((section) => {
      if (section.heading === 'What we never do') {
        return {
          ...section,
          list: [
            'Omniop never uses your data to train AI models.',
            ...(section.list ?? []).slice(1),
          ],
        };
      }
      if (section.heading === 'Who else handles your data') {
        return {
          ...section,
          list: (section.list ?? []).map((item) =>
            item.startsWith('Google (Gemini API')
              ? "Google (Gemini API, free plan), which answers chats and reads project descriptions. On this free plan Google may use what you send to the AI to improve its products, and people at Google may review it. Don't include sensitive or personal information in chats or project descriptions."
              : item,
          ),
        };
      }
      return section;
    }),
  };
}
