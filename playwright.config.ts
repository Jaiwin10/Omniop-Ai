import { randomBytes } from 'node:crypto';
import { defineConfig, devices } from '@playwright/test';

const API_PORT = 4000;
const WEB_PORT = 3000;
/**
 * Which browsers to run, comma-separated (default chromium). Run one browser per invocation: the
 * suite changes shared state (it settles a registry dispute, for example), and each run's global
 * setup restores it, so two browsers at once would trip over each other (KI-19).
 */
const BROWSERS = {
  chromium: devices['Desktop Chrome'],
  firefox: devices['Desktop Firefox'],
  webkit: devices['Desktop Safari'],
} as const;
const browsers = (process.env.E2E_BROWSERS ?? 'chromium')
  .split(',')
  .map((name) => name.trim())
  .filter((name): name is keyof typeof BROWSERS => {
    if (name in BROWSERS) return true;
    throw new Error(`E2E_BROWSERS: unknown browser "${name}" (chromium, firefox, webkit)`);
  });
if (browsers.length !== 1) {
  throw new Error('E2E_BROWSERS: name exactly one browser per run (see playwright.config.ts)');
}
const inheritedEnv = Object.fromEntries(
  Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined),
);

/**
 * End-to-end tests run against production builds: the bundled API (`pnpm build` first)
 * and `next start`. Requires DATABASE_URL to point at a migrated database.
 */
export default defineConfig({
  testDir: './tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: `http://127.0.0.1:${WEB_PORT}`, trace: 'off' },
  projects: browsers.map((name) => ({ name, use: { ...BROWSERS[name] } })),
  webServer: [
    {
      command: 'node apps/api/dist/server.js',
      url: `http://127.0.0.1:${API_PORT}/v1/health`,
      reuseExistingServer: !process.env.CI,
      env: {
        ...inheritedEnv,
        API_HOST: '127.0.0.1',
        API_PORT: String(API_PORT),
        LOG_LEVEL: 'warn',
        // Accounts: sign-in codes go to the development mailbox, read by the tests.
        NODE_ENV: 'test',
        MAIL_TRANSPORT: 'dev',
        // Tests that sign in through the page get their own admin: a new code replaces the last,
        // so parallel sign-ins to one account cancel each other (KI-83).
        ADMIN_EMAILS: 'admin@omniop.test,admin-auth@omniop.test,admin-journey@omniop.test',
        WEB_ORIGIN: `http://127.0.0.1:${WEB_PORT}`,
        // The web proxy runs on this machine: trust it for the client address (KI-39).
        TRUST_PROXY: 'loopback',
        // Chat: the scripted provider (never a real model), priced as a fixture model.
        AI_PROVIDER: 'fake',
        // ProofLab: a throwaway master key per run; people's keys go to an echoing fake provider.
        KEY_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
        AI_CHAT_MODEL: 'google/gemini-2.5-flash',
      },
    },
    {
      command: 'pnpm --filter @omniop/web start',
      url: `http://127.0.0.1:${WEB_PORT}`,
      reuseExistingServer: !process.env.CI,
      env: { ...inheritedEnv, API_INTERNAL_URL: `http://127.0.0.1:${API_PORT}` },
    },
  ],
});
