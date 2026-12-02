import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

const ADMIN = 'admin@omniop.test';
let address = 0;

/** Signs the admin in through the API; the browser context keeps the session cookie. */
async function signInAsAdmin(page: Page) {
  const headers = {
    origin: 'http://127.0.0.1:3000',
    'x-forwarded-for': `203.0.113.${(++address % 200) + 20}`,
  };
  await page.request.post('/api/v1/auth/email-otp/send-verification-otp', {
    headers,
    data: { email: ADMIN, type: 'sign-in' },
  });
  const mailbox = await page.request.get(`/api/v1/dev/mailbox?to=${encodeURIComponent(ADMIN)}`);
  const { messages } = (await mailbox.json()) as { messages: { tag: string; text: string }[] };
  const otp = messages.find((m) => m.tag === 'sign-in-code')?.text.match(/\b(\d{6})\b/)?.[1];
  const signedIn = await page.request.post('/api/v1/auth/sign-in/email-otp', {
    headers,
    data: { email: ADMIN, otp },
  });
  expect(signedIn.ok()).toBe(true);
}

test('an admin finds a disagreement between sources and settles it with an official link', async ({
  page,
}) => {
  await signInAsAdmin(page);
  await page.goto('/admin');
  await page.getByRole('link', { name: 'Model registry' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Model registry' })).toBeVisible();

  // Both fixture runs are listed.
  const runs = page.getByRole('region', { name: 'Latest updates' });
  await expect(runs.getByText('models.dev')).toBeVisible();
  await expect(runs.getByText('LiteLLM')).toBeVisible();

  // The fixtures disagree on Gemini 2.5 Pro's input price (0.75 vs 1.25 per 1M tokens).
  const disputes = page.getByRole('region', { name: 'Sources disagree' });
  const row = disputes
    .getByRole('row')
    .filter({ hasText: 'Gemini 2.5 Pro' })
    .filter({
      has: page.getByRole('cell', { name: 'Input price (USD per 1M tokens)', exact: true }),
    });
  await expect(row).toContainText('0.75');
  await expect(row).toContainText('1.25');

  // With the tables and the open form on screen, nothing serious for assistive technology.
  await row.getByRole('button', { name: /^Resolve / }).click();
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze();
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
  await disputes.getByRole('button', { name: 'Cancel' }).click();

  await row
    .getByRole('button', { name: 'Resolve Gemini 2.5 Pro, Input price (USD per 1M tokens)' })
    .click();
  await disputes.getByLabel('Correct value').fill('1.25');
  await disputes.getByLabel('Link to the official page').fill('https://ai.google.dev/pricing');
  await disputes.getByRole('button', { name: 'Save checked value' }).click();

  await expect(
    disputes.getByText('Resolved. The checked value now takes precedence.'),
  ).toBeVisible();
  await expect(row).toHaveCount(0);

  // The registry now reports the checked value as verified.
  const search = await page.request.get(
    '/api/v1/registry/offerings?q=gemini-2.5-pro&provider=google',
  );
  const { offerings } = (await search.json()) as {
    offerings: { modelKey: string; fields: Record<string, { value: string; status: string }> }[];
  };
  const pro = offerings.find((o) => o.modelKey === 'gemini-2.5-pro');
  expect(pro?.fields.input_price).toMatchObject({ value: '1.25', status: 'verified' });
});
