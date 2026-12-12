import { expect, test } from '@playwright/test';

test('a stored light theme is applied on the first painted frame', async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('omniop-theme', 'light');
    requestAnimationFrame(() => {
      // The page colour is on <html>: on the home page the body is see-through so the satin
      // behind the content shows (ADR-059).
      (window as unknown as { firstPaintBg: string }).firstPaintBg = getComputedStyle(
        document.documentElement,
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

test('the theme button shows the right icon before the app has loaded', async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem('omniop-theme', 'light'));
  // Without the app's scripts React never hydrates; only the inline theme script runs.
  await page.route(/\/_next\/static\/chunks\/.+\.js(\?.*)?$/, (route) => route.abort());
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  const toggle = page.locator('header button');
  await expect(toggle.locator('[data-icon="moon"]')).toBeVisible();
  await expect(toggle.locator('[data-icon="sun"]')).toBeHidden();
});

test.describe('on a device set to light mode', () => {
  test.use({ colorScheme: 'light' });

  test('the browser toolbar follows the app theme, not the system one', async ({ page }) => {
    await page.goto('/');
    const toolbar = page.locator('meta[name="theme-color"]');
    await expect(toolbar).toHaveCount(1);
    await expect(toolbar).toHaveAttribute('content', '#0A0A0B');
    await page.getByRole('button', { name: 'Switch to light theme' }).click();
    await expect(toolbar).toHaveAttribute('content', '#F7F7F4');
  });
});
