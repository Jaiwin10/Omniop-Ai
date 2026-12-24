import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('status page shows the live API status', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/status');

  await expect(page.getByRole('heading', { level: 1, name: 'System status' })).toBeVisible();
  await expect(page.getByText('Omniop is working normally.')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a wrong address gets an Omniop page with a way back, readable in the dark theme', async ({
  page,
}) => {
  const response = await page.goto('/no-such-page');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('This page does not exist');
  const { violations } = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
  expect(violations).toEqual([]);
  await page.getByRole('link', { name: 'Go to the home page' }).click();
  await expect(page).toHaveURL('/');
});

test('while the service is away the page says so, and recovers by itself on a check', async ({
  page,
}) => {
  await page.route('**/api/v1/viewer', (route) => route.fulfill({ status: 500, body: '' }));
  await page.goto('/');
  await expect(page.getByText("Omniop can't reach its data right now")).toBeVisible();
  await page.unroute('**/api/v1/viewer');
  await page.getByRole('button', { name: 'Check again' }).click();
  await expect(page.getByText("Omniop can't reach its data right now")).toHaveCount(0);
});
