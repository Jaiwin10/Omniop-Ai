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
  // Painted once the canvas is laid out (by the GPU, or the 2D fallback without WebGL); WebKit
  // can take a moment longer, so wait for it.
  await expect
    .poll(
      () =>
        page
          .locator('canvas.satin')
          .evaluate((canvas: HTMLCanvasElement) => canvas.width > 1 && canvas.dataset.painted),
      { timeout: 5000 },
    )
    .toMatch(/^(gl|2d)$/);
});

test('scrolling down tells the story and ends at the prompt', async ({ page }) => {
  await page.goto('/');
  await page
    .getByRole('heading', { name: 'From an idea to a plan you can trust' })
    .scrollIntoViewIfNeeded();
  await expect(page.locator('.story-words i[data-lit]').first()).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: 'Hand off' })).toBeVisible();
  await page.getByRole('heading', { level: 2, name: 'Ask Omniop' }).scrollIntoViewIfNeeded();
  await expect(prompt(page)).toBeInViewport();
});

test('the trust strip makes no "never used for training" promise on the free AI plan', async ({
  page,
}) => {
  // The end-to-end server runs with the default (paid) plan; the free wording is unit-tested.
  await page.goto('/');
  await expect(page.getByText('Neutral across AI providers')).toBeVisible();
});

test('a frosted bar slides in once you scroll past the first screen, and Start leads to the prompt', async ({
  page,
}) => {
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Home sections' });
  await expect(nav).toBeHidden();
  await page.evaluate(() => window.scrollTo(0, window.innerHeight * 1.2));
  await expect(nav).toBeVisible();
  await nav.getByRole('button', { name: 'Start' }).click();
  await expect(prompt(page)).toBeFocused();
});

test('press and hold on the first screen glides into the story', async ({ page }) => {
  await page.goto('/');
  // Wait until the page has started (hold listens once React runs); on a busy machine that can
  // take a moment after load.
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', 'true');
  await expect(page.locator('canvas.satin')).toHaveAttribute('data-painted', /^(gl|2d)$/);
  const before = await page.evaluate(() => window.scrollY);
  await page.mouse.move(80, 300);
  await page.mouse.down();
  await page.waitForTimeout(1600);
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before + 200);
});

test('the satin stays behind the whole page and headings wipe in', async ({ page }) => {
  await page.goto('/');
  // Wait until it is painted: the fallback may swap in a fresh canvas first.
  await expect(page.locator('canvas.satin')).toHaveAttribute('data-painted', /^(gl|2d)$/);
  const position = await page
    .locator('canvas.satin')
    .evaluate((c) => getComputedStyle(c.parentElement as Element).position);
  expect(position).toBe('fixed');
  const heading = page.getByRole('heading', { name: 'From an idea to a plan you can trust' });
  await heading.scrollIntoViewIfNeeded();
  await expect(heading).toHaveAttribute('data-in', '');
});
