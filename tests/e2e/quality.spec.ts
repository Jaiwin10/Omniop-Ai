import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { signInAsAdmin } from './helpers';

const THEMES = ['dark', 'light'] as const;
const SIZES = [
  { name: 'phone', viewport: { width: 390, height: 844 }, touch: true },
  { name: 'tablet', viewport: { width: 768, height: 1024 }, touch: true },
  { name: 'desktop', viewport: { width: 1440, height: 900 }, touch: false },
] as const;

const useStoredTheme = (page: Page, theme: (typeof THEMES)[number]) =>
  page.addInitScript((value) => {
    try {
      window.localStorage.setItem('omniop-theme', value);
    } catch {
      // Storage blocked: the page falls back to dark, which the dark run covers.
    }
  }, theme);

/** Opens a page and waits for the brand fonts, so layout is measured with the real text metrics. */
async function openSettled(page: Page, path = '/') {
  await page.goto(path);
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
}

test.describe('accessibility', () => {
  // People read the resting page; reduced motion shows it at once, so contrast is measured settled.
  test.use({ reducedMotion: 'reduce' });

  for (const theme of THEMES) {
    for (const path of ['/', '/status']) {
      test(`${path} in the ${theme} theme has no serious or critical axe violations`, async ({
        page,
      }) => {
        await useStoredTheme(page, theme);
        await page.goto(path);
        const { violations } = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
          .analyze();
        const blocking = violations
          .filter((v) => v.impact === 'serious' || v.impact === 'critical')
          .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
        expect(blocking).toEqual([]);
      });
    }
  }
});

for (const theme of THEMES) {
  test(`the welcome page loads cleanly in the ${theme} theme, in the brand fonts`, async ({
    page,
  }) => {
    const problems: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(`console: ${message.text()}`);
    });
    page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
    page.on('requestfailed', (request) => problems.push(`failed: ${request.url()}`));
    page.on('response', (response) => {
      if (response.status() >= 400) problems.push(`${response.status()}: ${response.url()}`);
    });
    await useStoredTheme(page, theme);
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    expect(problems).toEqual([]);

    const loaded = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts]
        .filter((face) => face.status === 'loaded' && !/fallback/i.test(face.family))
        .map((face) => face.family);
    });
    expect(loaded.some((family) => /host.?grotesk/i.test(family))).toBe(true);
    expect(loaded.some((family) => /fragment.?mono/i.test(family))).toBe(true);
  });
}

for (const size of SIZES) {
  test.describe(`${size.name} ${size.viewport.width}×${size.viewport.height}`, () => {
    // Layout is measured at rest: reduced motion means no entrance transforms are in flight.
    test.use({
      viewport: size.viewport,
      hasTouch: size.touch,
      isMobile: size.touch,
      reducedMotion: 'reduce',
    });

    test('nothing scrolls sideways, even with a very long prompt', async ({ page }) => {
      await openSettled(page);
      await page
        .getByRole('textbox')
        .fill(`${'https://example.com/a-long-link-without-any-spaces'.repeat(12)} `.repeat(4));
      const sideways = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(sideways).toBeLessThanOrEqual(0);
    });

    if (size.touch) {
      test('every control is at least 44px in both directions', async ({ page }) => {
        await openSettled(page);
        const small = await page.evaluate(() =>
          [...document.querySelectorAll('a, button, textarea, label:has(> input)')]
            .filter((el) => el.checkVisibility())
            .map((el) => {
              const box = el.getBoundingClientRect();
              const name = el.getAttribute('aria-label') ?? el.textContent?.trim() ?? el.tagName;
              return { name, width: Math.round(box.width), height: Math.round(box.height) };
            })
            .filter((c) => c.width < 44 || c.height < 44),
        );
        expect(small).toEqual([]);
      });
    }

    if (size.name !== 'phone') {
      // The home page scrolls on purpose to its story sections (ADR-056); the first screen fits.
      test('the welcome screen fits the viewport without a stray scrollbar', async ({ page }) => {
        await openSettled(page);
        const overflow = await page.evaluate(() => {
          const hero = document.querySelector('[data-welcome-hero]');
          return hero ? Math.round(hero.getBoundingClientRect().bottom - window.innerHeight) : 999;
        });
        expect(overflow).toBeLessThanOrEqual(1);
        const sideways = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(sideways).toBeLessThanOrEqual(0);
      });
    }
  });
}

// Common laptop windows once browser toolbars are taken off: 1366×768 and 1440×900 screens.
for (const viewport of [
  { width: 1366, height: 657 },
  { width: 1440, height: 789 },
]) {
  test.describe(`laptop ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport, reducedMotion: 'reduce' });

    // The prompt sits at the end of the story (ADR-058); the name, the mark and the way to it
    // are on the first screen, and one click brings the prompt and its examples into view.
    test('the name, the mark and Start planning are above the fold', async ({ page }) => {
      await openSettled(page);
      for (const locator of [
        page.getByRole('heading', { level: 1, name: 'omniop' }),
        page.getByRole('button', { name: 'Ask Omniop: go to the prompt' }),
        page.getByRole('button', { name: 'Start planning' }),
      ]) {
        const box = await locator.boundingBox();
        expect(box).not.toBeNull();
        expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(viewport.height);
      }
      await page.getByRole('button', { name: 'Start planning' }).click();
      await expect(page.getByRole('list', { name: 'Try an example' })).toBeInViewport();
    });
  });
}

// --- Account pages (Slice 2) --------------------------------------------------------------------

const ACCOUNT_PAGES = [
  { path: '/sign-in', signedIn: false },
  { path: '/waitlist', signedIn: false },
  { path: '/privacy', signedIn: false },
  { path: '/terms', signedIn: false },
  { path: '/account', signedIn: true },
  { path: '/admin', signedIn: true },
  { path: '/admin/registry', signedIn: true },
  { path: '/chat', signedIn: true },
  { path: '/models', signedIn: false },
  { path: '/projects', signedIn: true },
  { path: '/models/google/gemini-2.5-pro', signedIn: false },
  { path: '/models/compare', signedIn: false },
];

test.describe('account pages: accessibility', () => {
  test.use({ reducedMotion: 'reduce' });

  for (const theme of THEMES) {
    for (const { path, signedIn } of ACCOUNT_PAGES) {
      test(`${path} in the ${theme} theme has no serious or critical axe violations`, async ({
        page,
      }) => {
        if (signedIn) await signInAsAdmin(page, '192.0.2');
        await useStoredTheme(page, theme);
        await page.goto(path);
        // A missing session would redirect to /sign-in, which would pass for the wrong page.
        expect(new URL(page.url()).pathname).toBe(path);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        const { violations } = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
          .analyze();
        const blocking = violations
          .filter((v) => v.impact === 'serious' || v.impact === 'critical')
          .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
        expect(blocking).toEqual([]);
      });
    }
  }
});

for (const size of SIZES) {
  test.describe(`account pages at ${size.name} ${size.viewport.width}×${size.viewport.height}`, () => {
    test.use({
      viewport: size.viewport,
      hasTouch: size.touch,
      isMobile: size.touch,
      reducedMotion: 'reduce',
    });

    test('nothing scrolls sideways and every control is big enough to tap', async ({ page }) => {
      await signInAsAdmin(page, '192.0.2');
      for (const { path } of ACCOUNT_PAGES) {
        await page.goto(path === '/sign-in' ? '/sign-in?reauth=1' : path);
        expect(new URL(page.url()).pathname, path).toBe(path);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await page.evaluate(async () => {
          await document.fonts.ready;
        });
        const sideways = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(sideways, path).toBeLessThanOrEqual(0);
        if (!size.touch) continue;
        const small = await page.evaluate(() =>
          [
            ...document.querySelectorAll(
              'a, button, textarea, input:not(.sr-only), label:has(> input), [role="switch"]',
            ),
          ]
            // Links inside a sentence are exempt (WCAG 2.5.8 inline exception).
            .filter((el) => el.checkVisibility() && !(el.tagName === 'A' && el.closest('p')))
            .map((el) => {
              const box = el.getBoundingClientRect();
              const name = el.getAttribute('aria-label') ?? el.textContent?.trim() ?? el.tagName;
              return { name, width: Math.round(box.width), height: Math.round(box.height) };
            })
            .filter((c) => c.width < 44 || c.height < 44),
        );
        expect(small, path).toEqual([]);
      }
    });
  });
}
