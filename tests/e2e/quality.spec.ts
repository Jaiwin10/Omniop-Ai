import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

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
      test('the welcome screen fits the viewport without a stray scrollbar', async ({ page }) => {
        await openSettled(page);
        const extra = await page.evaluate(
          () => document.documentElement.scrollHeight - window.innerHeight,
        );
        expect(extra).toBeLessThanOrEqual(0);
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

    test('the prompt and its examples are above the fold', async ({ page }) => {
      await openSettled(page);
      const examples = await page.getByRole('list', { name: 'Try an example' }).boundingBox();
      expect(examples).not.toBeNull();
      expect((examples?.y ?? 0) + (examples?.height ?? 0)).toBeLessThanOrEqual(viewport.height);
    });
  });
}

// --- Account pages (Slice 2) --------------------------------------------------------------------

const ADMIN = 'admin@omniop.test';
let address = 0;

/** Signs the admin in through the API; the browser context keeps the session cookie. */
async function signInAsAdmin(page: Page) {
  const headers = {
    origin: 'http://127.0.0.1:3000',
    'x-forwarded-for': `192.0.2.${(++address % 200) + 20}`,
  };
  await page.request.post('/api/v1/auth/email-otp/send-verification-otp', {
    headers,
    data: { email: ADMIN, type: 'sign-in' },
  });
  const mailbox = await page.request.get(`/api/v1/dev/mailbox?to=${encodeURIComponent(ADMIN)}`);
  const { messages } = (await mailbox.json()) as { messages: { tag: string; text: string }[] };
  const otp = messages.find((m) => m.tag === 'sign-in-code')?.text.match(/\b(\d{6})\b/)?.[1];
  const signedIn = await page.request.post('/api/v1/auth/sign-in/email-otp', {
    headers,
    data: { email: ADMIN, otp },
  });
  expect(signedIn.ok()).toBe(true);
}

const ACCOUNT_PAGES = [
  { path: '/sign-in', signedIn: false },
  { path: '/waitlist', signedIn: false },
  { path: '/account', signedIn: true },
  { path: '/admin', signedIn: true },
  { path: '/admin/registry', signedIn: true },
];

test.describe('account pages: accessibility', () => {
  test.use({ reducedMotion: 'reduce' });

  for (const theme of THEMES) {
    for (const { path, signedIn } of ACCOUNT_PAGES) {
      test(`${path} in the ${theme} theme has no serious or critical axe violations`, async ({
        page,
      }) => {
        if (signedIn) await signInAsAdmin(page);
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
      await signInAsAdmin(page);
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
