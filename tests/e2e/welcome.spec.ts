import { expect, test } from '@playwright/test';
import { ready } from './helpers';

const prompt = (page: import('@playwright/test').Page) =>
  page.getByRole('textbox', { name: 'Describe what you want to build' });

test('first visit: the mint point flies into the prompt, which ends up focused', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-entrance', 'full');
  // By design the prompt is focused only with a mouse or trackpad (a touch screen would pop up
  // its keyboard). Some headless browsers report no such pointer; then nothing may take focus.
  const finePointer = await page.evaluate(() => window.matchMedia('(pointer: fine)').matches);
  if (finePointer) {
    await expect(prompt(page)).toBeFocused({ timeout: 4000 });
  } else {
    test.info().annotations.push({ type: 'note', description: 'browser reports no fine pointer' });
    await page.waitForTimeout(1800);
    await expect(prompt(page)).not.toBeFocused();
  }
  await expect(page.locator('[data-caret-flyer]')).toHaveCount(0);
});

test('the draft survives a reload', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  await prompt(page).fill('A marketplace for local tutors');
  await page.reload();
  await expect(prompt(page)).toHaveValue('A marketplace for local tutors');
});

test('an example fills the prompt; submitting gives an honest status and keeps the text', async ({
  page,
}) => {
  await page.goto('/');
  await ready(page);
  await page.getByRole('button', { name: 'Can I build a resume screener for free?' }).click();
  await expect(prompt(page)).toHaveValue('Can I build a resume screener for free?');
  await page.getByRole('button', { name: 'Plan this project' }).click();
  await expect(page.getByRole('status')).toContainText('Saved on this device');
  await expect(prompt(page)).toHaveValue('Can I build a resume screener for free?');
});

test('arrow keys move between modes', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('radio', { name: 'Plan a project' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Ask anything' })).toBeChecked();
  await expect(page.getByRole('textbox', { name: 'Ask Omniop anything' })).toBeVisible();
});

test('a very long prompt scrolls inside its box without breaking the page', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  await prompt(page).fill('An idea that keeps going. '.repeat(160));
  const box = await prompt(page).boundingBox();
  expect(box?.height ?? 0).toBeLessThanOrEqual(240);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
});
