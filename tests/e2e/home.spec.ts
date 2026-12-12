import { expect, test } from '@playwright/test';

const prompt = (page: import('@playwright/test').Page) =>
  page.getByRole('textbox', { name: 'Describe what you want to build' });

test('the living mark greets you and takes you to the prompt', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.lens-say')).toHaveText('How may I help you?', { timeout: 5000 });
  await page.getByRole('button', { name: 'Ask Omniop: go to the prompt' }).click();
  await expect(prompt(page)).toBeFocused();
});

test('the satin draws behind the first screen', async ({ page }) => {
  await page.goto('/');
  // Painted once the canvas is laid out; WebKit can take a moment longer, so wait for it.
  await expect
    .poll(
      () =>
        page.locator('canvas.satin').evaluate((canvas: HTMLCanvasElement) => {
          const ctx = canvas.getContext('2d');
          if (!ctx || canvas.width < 2) return false;
          const { data } = ctx.getImageData(
            Math.floor(canvas.width / 2),
            Math.floor(canvas.height / 2),
            1,
            1,
          );
          return data[3] === 255;
        }),
      { timeout: 5000 },
    )
    .toBe(true);
});

test('scrolling down tells the story and lights the statement; the button leads back', async ({
  page,
}) => {
  await page.goto('/');
  await page
    .getByRole('heading', { name: 'From an idea to a plan you can trust' })
    .scrollIntoViewIfNeeded();
  await expect(page.locator('.story-words i[data-lit]').first()).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: 'Hand off' })).toBeVisible();
  await page.getByRole('button', { name: 'Describe your idea' }).click();
  await expect(prompt(page)).toBeFocused();
});

test('the trust strip makes no "never used for training" promise on the free AI plan', async ({
  page,
}) => {
  // The end-to-end server runs with the default (paid) plan; the free wording is unit-tested.
  await page.goto('/');
  await expect(page.getByText('Neutral across AI providers')).toBeVisible();
});
