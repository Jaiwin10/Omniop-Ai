import { expect, test } from '@playwright/test';

test('the glow is behind every page, and nothing solid covers it', async ({ page }) => {
  for (const path of ['/models', '/privacy', '/sign-in']) {
    await page.goto(path);
    await expect(page.locator('.glow')).toHaveCount(1);
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(
      'rgba(0, 0, 0, 0)',
    );
  }
});

test('the home page keeps its satin instead of the glow', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('canvas.satin')).toHaveCount(1);
  await expect(page.locator('.glow')).toHaveCount(0);
});
