import { readFile } from 'node:fs/promises';
import { type Browser, expect, type Page, test } from '@playwright/test';
import { ready, signInAsAdmin } from './helpers';

let client = 0;

/** A separate person: own cookies and own client address (code requests are limited per address). */
async function person(browser: Browser) {
  const context = await browser.newContext({
    baseURL: 'http://127.0.0.1:3000',
    acceptDownloads: true,
    extraHTTPHeaders: { 'x-forwarded-for': `198.51.100.${(++client % 200) + 30}` },
  });
  return { context, page: await context.newPage() };
}

async function signInCodes(page: Page, email: string): Promise<string[]> {
  const response = await page.request.get(`/api/v1/dev/mailbox?to=${encodeURIComponent(email)}`);
  const { messages } = (await response.json()) as { messages: { tag: string; text: string }[] };
  return messages
    .filter((message) => message.tag === 'sign-in-code')
    .map((message) => message.text.match(/\b(\d{6})\b/)?.[1] ?? '');
}

async function signIn(page: Page, email: string, next: string) {
  await page.goto(`/sign-in?next=${encodeURIComponent(next)}`);
  // Typing before React takes over can be lost (Firefox is often slower to get there).
  await ready(page);
  await page.getByLabel('Email').fill(email);
  // The code email is sent after the request answers: wait for the new one rather than reading
  // an older code still in the mailbox (the admin signs in many times across the suite).
  const before = (await signInCodes(page, email)).length;
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await expect(page.getByText('a 6-digit code is on its way')).toBeVisible();
  let codes: string[] = [];
  await expect
    .poll(async () => {
      codes = await signInCodes(page, email);
      return codes.length;
    })
    .toBeGreaterThan(before);
  await page.getByLabel('6-digit code').fill(codes[0] ?? '');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((url) => url.pathname === next);
  await ready(page);
}

test('from the waitlist to an account, and gone again', async ({ browser }) => {
  test.setTimeout(60_000);
  const email = `journey-${Date.now()}@example.test`;
  const visitor = await person(browser);
  const admin = await person(browser);

  // A visitor joins the waitlist.
  await visitor.page.goto('/waitlist');
  await ready(visitor.page);
  await visitor.page.getByLabel('Email').fill(email);
  await visitor.page
    .getByLabel('What would you like to build? (optional)')
    .fill('A tutoring marketplace');
  await visitor.page.getByRole('button', { name: 'Join the waitlist' }).click();
  await expect(visitor.page.getByText("You're on the list.")).toBeVisible();

  // The admin invites them from the waitlist.
  // Its own admin, so no parallel test's sign-in replaces this one's code (KI-83).
  await signInAsAdmin(admin.page, '100.64.0', 'admin-journey@omniop.test');
  await admin.page.goto('/admin');
  await ready(admin.page);
  await admin.page.getByRole('button', { name: `Invite ${email}` }).click();
  await expect(
    admin.page.getByRole('row', { name: new RegExp(email) }).filter({ hasText: 'Pending' }),
  ).toBeVisible();

  // They sign in, and their draft lives in their workspace, not on the device.
  await signIn(visitor.page, email, '/');
  const prompt = visitor.page.getByRole('textbox', { name: 'Describe what you want to build' });
  const saved = visitor.page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/v1/drafts/omniop-draft') &&
      response.request().method() === 'PUT',
  );
  await prompt.fill('A booking app for yoga studios');
  await saved;
  await visitor.page.reload();
  await expect(prompt).toHaveValue('A booking app for yoga studios');
  expect(
    await visitor.page.evaluate(() => window.localStorage.getItem('omniop-draft')),
  ).toBeFalsy();

  // Their data export contains the draft.
  await visitor.page.goto('/account');
  const download = visitor.page.waitForEvent('download');
  await visitor.page.getByRole('link', { name: 'Download my data' }).click();
  const file = await (await download).path();
  expect(await readFile(file, 'utf8')).toContain('A booking app for yoga studios');

  // They delete their account and are signed out.
  await visitor.page.getByLabel('Type your email to confirm').fill(email);
  await visitor.page.getByRole('button', { name: 'Delete my account' }).click();
  await visitor.page.waitForURL((url) => url.pathname === '/');
  await expect(visitor.page.getByRole('link', { name: 'Sign in' })).toBeVisible();

  // No new code comes for them, and the admin's lists no longer show them.
  const codesBefore = (await signInCodes(visitor.page, email)).length;
  await visitor.page.goto('/sign-in');
  await ready(visitor.page);
  await visitor.page.getByLabel('Email').fill(email);
  await visitor.page.getByRole('button', { name: 'Email me a code' }).click();
  await expect(visitor.page.getByText('a 6-digit code is on its way')).toBeVisible();
  expect(await signInCodes(visitor.page, email)).toHaveLength(codesBefore);
  await admin.page.reload();
  await expect(admin.page.getByRole('heading', { name: 'Waitlist' })).toBeVisible();
  await expect(admin.page.getByText(email)).toHaveCount(0);

  await visitor.context.close();
  await admin.context.close();
});
