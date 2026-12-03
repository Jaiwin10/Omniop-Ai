import { expect, type Page } from '@playwright/test';

export const ADMIN = 'admin@omniop.test';
let address = 0;

type Mail = { tag: string; text: string };

async function mailFor(page: Page, email: string): Promise<Mail[]> {
  const response = await page.request.get(`/api/v1/dev/mailbox?to=${encodeURIComponent(email)}`);
  return ((await response.json()) as { messages: Mail[] }).messages;
}

/**
 * Signs the admin in through the API; the browser context keeps the session cookie. The code
 * email is delivered after the request answers, so this waits for the new message instead of
 * reading whatever code arrived last.
 */
export async function signInAsAdmin(page: Page, network: string): Promise<void> {
  const headers = {
    origin: 'http://127.0.0.1:3000',
    'x-forwarded-for': `${network}.${(++address % 200) + 20}`,
  };
  const before = (await mailFor(page, ADMIN)).length;
  const sent = await page.request.post('/api/v1/auth/email-otp/send-verification-otp', {
    headers,
    data: { email: ADMIN, type: 'sign-in' },
  });
  let messages: Mail[] = [];
  await expect
    .poll(async () => {
      messages = await mailFor(page, ADMIN);
      return messages.length;
    })
    .toBeGreaterThan(before);
  const otp = messages.find((m) => m.tag === 'sign-in-code')?.text.match(/\b(\d{6})\b/)?.[1];
  const signedIn = await page.request.post('/api/v1/auth/sign-in/email-otp', {
    headers,
    data: { email: ADMIN, otp },
  });
  expect(
    signedIn.ok(),
    `code ${sent.status()}, sign-in ${signedIn.status()} ${await signedIn.text()}`,
  ).toBe(true);
}
