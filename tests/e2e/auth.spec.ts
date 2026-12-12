import { expect, type Page, test } from '@playwright/test';
import { ready } from './helpers';

// Its own admin, so no parallel test's sign-in replaces this one's code (KI-83).
const ADMIN = 'admin-auth@omniop.test';
let client = 0;

// Code requests are limited per client address; each test gets its own, as real visitors do.
test.beforeEach(async ({ page }) => {
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': `198.51.100.${(++client % 250) + 1}` });
});

async function latestCode(page: Page, email: string): Promise<string> {
  const response = await page.request.get(`/api/v1/dev/mailbox?to=${encodeURIComponent(email)}`);
  const { messages } = (await response.json()) as { messages: { text: string }[] };
  return messages[0]?.text.match(/\b(\d{6})\b/)?.[1] ?? '';
}

test('an admin signs in with an emailed code, stays signed in and signs out', async ({ page }) => {
  await page.goto('/sign-in?next=/status');
  await ready(page);
  await page.getByLabel('Email').fill(ADMIN);
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await expect(page.getByText('a 6-digit code is on its way')).toBeVisible();
  await page.getByLabel('6-digit code').fill(await latestCode(page, ADMIN));
  await page.getByRole('button', { name: 'Sign in' }).click();
  // The sign-in URL itself ends in next=/status, so wait for the path, not the text.
  await page.waitForURL((url) => url.pathname === '/status');

  await page.reload();
  await page.getByRole('button', { name: 'Account menu' }).click();
  await expect(page.getByRole('link', { name: 'Admin' })).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
});

test('an uninvited email gets the neutral answer and no code', async ({ page }) => {
  const stranger = `stranger-${Date.now()}@example.test`;
  await page.goto('/sign-in');
  await ready(page);
  await page.getByLabel('Email').fill(stranger);
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await expect(page.getByText('a 6-digit code is on its way')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Join the waitlist' })).toBeVisible();
  expect(await latestCode(page, stranger)).toBe('');
});
