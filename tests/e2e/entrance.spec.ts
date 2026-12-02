import { expect, test } from '@playwright/test';

const opacityOf = (page: import('@playwright/test').Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((el) => Number(getComputedStyle(el).opacity));

test('first visit plays the full entrance; a return visit plays the brief one', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-entrance', 'full');
  await page.waitForTimeout(1900);
  expect(await opacityOf(page, '.welcome-mark .focus-dot')).toBe(1);
  expect(await opacityOf(page, 'h1 .enter-mask')).toBe(1);

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-entrance', 'brief');
  await page.waitForTimeout(500);
  expect(await opacityOf(page, 'h1 .enter-mask')).toBe(1);
});

test.describe('with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('nothing animates and everything is visible immediately', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-entrance', 'none');
    expect(await opacityOf(page, 'h1 .enter-mask')).toBe(1);
    expect(await opacityOf(page, '.welcome-mark .focus-dot')).toBe(1);
    const animations = await page.evaluate(() => document.getAnimations().length);
    expect(animations).toBe(0);
  });
});
