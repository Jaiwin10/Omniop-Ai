import { expect, test } from '@playwright/test';

test('home page shows the foundation status from the live API', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');

  await expect(page.getByRole('heading', { level: 1, name: 'Omniop AI' })).toBeVisible();
  await expect(page.getByText('The intelligence behind your AI stack.')).toBeVisible();
  await expect(page.getByText('API: ready')).toBeVisible();
  expect(errors).toEqual([]);
});
