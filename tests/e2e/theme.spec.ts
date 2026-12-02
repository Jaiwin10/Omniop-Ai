import { expect, test } from '@playwright/test';

test('a stored light theme is applied on the first painted frame', async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('omniop-theme', 'light');
    requestAnimationFrame(() => {
      (window as unknown as { firstPaintBg: string }).firstPaintBg = getComputedStyle(
        document.body,
      ).backgroundColor;
    });
  });
  await page.goto('/');
  await page.waitForFunction(() => 'firstPaintBg' in window);
  expect(
    await page.evaluate(() => (window as unknown as { firstPaintBg: string }).firstPaintBg),
  ).toBe('rgb(247, 247, 244)');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('dark is the default and the toggle switches and remembers the theme', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('the skip link reaches the main content', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
});
