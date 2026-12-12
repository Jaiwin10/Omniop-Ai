import { expect, test } from '@playwright/test';

const opacityOf = (page: import('@playwright/test').Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((el) => Number(getComputedStyle(el).opacity));

/** The element's animations, for a failure message: name, state, time and timing. */
const animationsOf = (page: import('@playwright/test').Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((el) =>
      JSON.stringify({
        visibility: document.visibilityState,
        timeline: document.timeline.currentTime,
        animations: el.getAnimations().map((a) => ({
          name: a instanceof CSSAnimation ? a.animationName : a.constructor.name,
          state: a.playState,
          time: a.currentTime,
          start: a.startTime,
          timing: a.effect?.getComputedTiming(),
        })),
        style: getComputedStyle(el).animation,
      }),
    );

/**
 * Fully visible once its entrance has finished; says why not if it is not. It waits for the
 * entrance to end rather than checking at a fixed moment: on a slow machine (CI's WebKit) an
 * animation can start late. How fast it settles is checked separately below, deterministically.
 */
async function expectVisible(page: import('@playwright/test').Page, selector: string) {
  const settled = () =>
    page
      .locator(selector)
      .first()
      .evaluate((el) => el.getAnimations().every((a) => a.playState === 'finished'));
  await expect.poll(settled, { timeout: 5_000 }).toBe(true);
  const opacity = await opacityOf(page, selector);
  expect(opacity, opacity === 1 ? '' : await animationsOf(page, selector)).toBe(1);
}

test('first visit plays the full entrance; a return visit plays the brief one', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-entrance', 'full');
  await page.waitForTimeout(1900);
  await expectVisible(page, '.welcome-mark .focus-dot');
  await expectVisible(page, 'h1 .enter-mask');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-entrance', 'brief');
  await page.waitForTimeout(500);
  await expectVisible(page, 'h1 .enter-mask');
});

test.describe('with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('nothing moves and everything is visible immediately', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-entrance', 'none');
    expect(await opacityOf(page, 'h1 .enter-mask')).toBe(1);
    expect(await opacityOf(page, '.welcome-mark .focus-dot')).toBe(1);
    // Reduced motion means nothing moves. A focus ring may still fade its colour.
    const moving = await page.evaluate(() =>
      document
        .getAnimations()
        .filter((a) => !(a instanceof CSSTransition && /(^|-)color$/.test(a.transitionProperty)))
        .map((a) =>
          a instanceof CSSTransition
            ? `transition ${a.transitionProperty}`
            : a instanceof CSSAnimation
              ? `animation ${a.animationName}`
              : 'script animation',
        ),
    );
    expect(moving).toEqual([]);
  });
});

test('the full entrance is choreographed to settle within 1.6 seconds', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-entrance', 'full');
  // Deterministic: each animation's end time is its delay plus its duration.
  const endTimes = await page.evaluate(() =>
    document
      .getAnimations()
      .filter((a) => a instanceof CSSAnimation)
      .map((a) => Number(a.effect?.getComputedTiming().endTime ?? 0)),
  );
  expect(endTimes.length).toBeGreaterThan(0);
  expect(Math.max(...endTimes)).toBeLessThanOrEqual(1600);
});
