import { expect, test } from '@playwright/test';

test('status page shows the live API status', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/status');

  await expect(page.getByRole('heading', { level: 1, name: 'System status' })).toBeVisible();
  await expect(page.getByText('API: ready')).toBeVisible();
  expect(errors).toEqual([]);
});
