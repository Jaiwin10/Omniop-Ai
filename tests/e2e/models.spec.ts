import { expect, test } from '@playwright/test';

// The registry is seeded from the committed fixtures (real excerpts) by the global setup.

test('a person explores, filters and picks models to compare', async ({ page }) => {
  // No account: the catalogue is public.
  await page.goto('/models');
  await expect(page.getByRole('heading', { level: 1, name: 'Models' })).toBeVisible();
  await expect(page.getByText(/of \d+ models/)).toBeVisible();

  // Gemini 2.5 models are marked deprecated in the fixtures: hidden until retired ones are included.
  await page.getByLabel('Search by name').fill('gemini');
  await expect(page.getByText('No models match these filters.')).toBeVisible();
  // People click the visible label; the native input is visually hidden behind a 44 px target.
  const tick = (name: string) =>
    page.locator('label', { has: page.getByRole('checkbox', { name }) }).click();
  await tick('Include retired models');
  await expect(page.getByRole('link', { name: 'Gemini 2.5 Flash' })).toBeVisible();
  await expect(page).toHaveURL(/q=gemini/);
  await expect(page).toHaveURL(/includeRetired=true/);

  // A price filter keeps usable values and says what it hid.
  await page.getByLabel('Highest input price (USD per million tokens)').fill('1');
  await expect(page.getByRole('link', { name: 'Gemini 2.5 Flash' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Gemini 2.5 Pro' })).toHaveCount(0);
  await expect(page.getByText(/models? hidden: input price disputed or not listed/)).toBeVisible();
  await expect(page.getByText(/^1 models/)).toHaveCount(0);

  // Every row carries its sources and the date they were confirmed.
  await expect(page.getByText(/models\.dev.* · confirmed \d+ \w+ \d{4}/).first()).toBeVisible();

  // Back to an empty filter and pick two models to compare.
  await page.getByLabel('Highest input price (USD per million tokens)').fill('');
  await tick('Compare Gemini 2.5 Flash');
  await tick('Compare Gemini 2.5 Pro');
  await expect(page.getByRole('link', { name: 'Compare 2 models' })).toHaveAttribute(
    'href',
    '/models/compare?m=google%2Fgemini-2.5-flash&m=google%2Fgemini-2.5-pro',
  );
});

test('a model page shows every fact with its sources, and two models compare side by side', async ({
  page,
}) => {
  await page.goto('/models/google/gemini-2.5-pro');
  await expect(page.getByRole('heading', { level: 1, name: 'Gemini 2.5 Pro' })).toBeVisible();
  await expect(page.getByText(/Sources disagree on: .*Input price/)).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Capabilities' })).toBeVisible();
  // Sources disagree on its price, so the cost is the range between them.
  const calculator = page.getByRole('region', { name: 'What would this cost you?' });
  await expect(calculator.getByText(/Sources disagree on this model's price/)).toBeVisible();

  await page.goto('/models/google/gemini-2.5-flash');
  await expect(calculator.getByText('a month, estimated')).toBeVisible();
  // Model ids are the code font's place; the browser fetches it only where it is used.
  const codeFont = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].some(
      (face) => face.status === 'loaded' && /fragment.?mono/i.test(face.family),
    );
  });
  expect(codeFont).toBe(true);
  const before = await calculator.getByText(/^USD [\d,.]+$/).innerText();
  await calculator.getByLabel('People a month').fill('100000');
  await expect(calculator.getByText(/^USD [\d,.]+$/)).not.toHaveText(before);
  // The same numbers, when things go wrong.
  await calculator.getByText('What could go wrong with this bill?').click();
  await expect(calculator.getByText('A very bad month')).toBeVisible();

  await page.goto('/models/compare?m=google%2Fgemini-2.5-flash&m=google%2Fgemini-2.5-pro');
  await expect(page.getByRole('heading', { level: 1, name: 'Compare models' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Gemini 2.5 Flash' })).toBeVisible();
  const price = page.getByRole('row', { name: /Input price/ });
  await expect(price.getByText('Differs')).toBeVisible();
});
