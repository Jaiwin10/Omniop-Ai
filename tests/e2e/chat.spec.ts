import { expect, test } from '@playwright/test';
import { ready, signInAsAdmin } from './helpers';

// The API runs the scripted fake provider (AI_PROVIDER=fake): it answers "You said: <message>",
// one word every 250 ms. No real model is called by the end-to-end tests.

// Reading the clipboard back needs a permission only Chromium grants (KI-19). Elsewhere the test
// records what the page copied by wrapping navigator.clipboard.writeText, which still runs.
test.use({
  permissions: async ({ browserName }, use) =>
    use(browserName === 'chromium' ? ['clipboard-read', 'clipboard-write'] : []),
});
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const clipboard = navigator.clipboard;
    if (!clipboard) return;
    const original = clipboard.writeText.bind(clipboard);
    clipboard.writeText = async (text: string) => {
      (window as unknown as { __copied?: string }).__copied = text;
      await original(text).catch(() => undefined);
    };
  });
});

/** What the page last copied: the real clipboard in Chromium, the recorded text elsewhere. */
const copiedText = (page: import('@playwright/test').Page, browserName: string) =>
  page.evaluate((chromium) => {
    if (chromium) return navigator.clipboard.readText();
    return (window as unknown as { __copied?: string }).__copied ?? '';
  }, browserName === 'chromium');

test('a person chats: streaming, persistence, stop, retry, edit, copy, feedback, search, delete', async ({
  page,
  browserName,
}) => {
  test.setTimeout(60_000);
  await signInAsAdmin(page, '198.18.0');
  await page.goto('/chat');
  const word = `zebra${Date.now()}`;
  const box = page.getByLabel('Message Omniop');

  // Streaming reaches the browser through the web proxy before the reply ends.
  await box.fill(`Plan a ${word} tutoring app for kids`);
  await box.press('Enter');
  const stop = page.getByRole('button', { name: 'Stop' });
  await expect(stop).toBeVisible();
  await expect(page.getByText('You said:')).toBeVisible();
  await expect(stop).toBeVisible();
  await expect(page.getByText(`You said: Plan a ${word} tutoring app for kids`)).toBeVisible();
  await expect(stop).toBeHidden();
  await expect(page).toHaveURL(/\/chat\/[0-9a-f-]{36}$/);
  const conversationUrl = page.url();

  // Kept across a reload.
  await page.reload();
  await expect(page.getByText(`You said: Plan a ${word} tutoring app for kids`)).toBeVisible();

  // Copy and feedback.
  await page.getByRole('button', { name: 'Copy' }).click();
  expect(await copiedText(page, browserName)).toBe(
    `You said: Plan a ${word} tutoring app for kids`,
  );
  await page.getByRole('button', { name: 'Helpful', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Helpful', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  // Stop mid-reply keeps the partial text; Try again finishes it.
  await box.fill('one two three four five six seven eight nine ten eleven twelve');
  await box.press('Enter');
  await expect(page.getByText(/You said: one two/)).toBeVisible();
  await stop.click();
  await expect(page.getByText('You stopped this reply.')).toBeVisible();
  await expect(page.getByText(/^You said: .*twelve$/)).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('You stopped this reply.')).toBeVisible();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText(/You said: one two .* twelve/)).toBeVisible({ timeout: 10_000 });

  // Edit the last message: what followed is replaced.
  await page.getByRole('button', { name: 'Edit' }).click();
  const edit = page.getByLabel('Edit your message');
  await edit.fill('A shorter question');
  await page.getByRole('button', { name: 'Send edited message' }).click();
  await expect(page.getByText('You said: A shorter question')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText(/twelve/)).toHaveCount(0);

  // Search finds the conversation; delete removes it.
  await page.goto('/chat');
  await ready(page);
  await page.getByLabel('Search conversations').fill(word);
  await expect(page.getByRole('link', { name: new RegExp(word) })).toBeVisible();
  await page.goto(conversationUrl);
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Delete conversation' }).click();
  await expect(page).toHaveURL(/\/chat$/);
  await ready(page);
  await page.getByLabel('Search conversations').fill(word);
  await expect(page.getByText('Nothing matches that search.')).toBeVisible();
});

test('the welcome prompt opens a conversation in chat mode', async ({ page }) => {
  await signInAsAdmin(page, '198.18.0');
  await page.goto('/');
  await ready(page);
  // The prompt is at the end of the home page (ADR-058): go there as a person would.
  await page.getByRole('button', { name: 'Start planning' }).click();
  await expect(page.getByRole('textbox')).toBeInViewport();
  await page.getByText('Ask anything', { exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Ask anything' })).toBeChecked();
  await page.getByRole('textbox').fill('Do I even need AI for tagging tickets?');
  await page.getByRole('textbox').press('Enter');
  await expect(page).toHaveURL(/\/chat\/[0-9a-f-]{36}$/);
  await expect(page.getByText('You said: Do I even need AI for tagging tickets?')).toBeVisible();
});
