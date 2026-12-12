import { expect, type Page } from '@playwright/test';

export const ADMIN = 'admin@omniop.test';
let address = 0;

type Mail = { tag: string; text: string };

async function mailFor(page: Page, email: string): Promise<Mail[]> {
  const response = await page.request.get(`/api/v1/dev/mailbox?to=${encodeURIComponent(email)}`);
  return ((await response.json()) as { messages: Mail[] }).messages;
}

/**
 * Signs the admin in through the API; the browser context keeps the session cookie. The code
 * email is delivered after the request answers, so this waits for the new message instead of
 * reading whatever code arrived last. Tests run in parallel and all sign in as the admin; a new
 * code replaces the previous one, so a code another test asked for at the same moment can win.
 * Then this asks again (from a new address, so the per-address code limit is not reached).
 */
export async function signInAsAdmin(page: Page, network: string, email = ADMIN): Promise<void> {
  let failure = '';
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const headers = {
      origin: 'http://127.0.0.1:3000',
      'x-forwarded-for': `${network}.${(++address % 200) + 20}`,
    };
    const before = (await mailFor(page, email)).length;
    const sent = await page.request.post('/api/v1/auth/email-otp/send-verification-otp', {
      headers,
      data: { email, type: 'sign-in' },
    });
    let messages: Mail[] = [];
    await expect
      .poll(async () => {
        messages = await mailFor(page, email);
        return messages.length;
      })
      .toBeGreaterThan(before);
    const otp = messages.find((m) => m.tag === 'sign-in-code')?.text.match(/\b(\d{6})\b/)?.[1];
    const signedIn = await page.request.post('/api/v1/auth/sign-in/email-otp', {
      headers,
      data: { email, otp },
    });
    if (signedIn.ok()) return;
    failure = `code ${sent.status()}, sign-in ${signedIn.status()} ${await signedIn.text()}`;
    if (!/INVALID_OTP/.test(failure)) break;
    await page.waitForTimeout(200 + Math.random() * 600);
  }
  expect(false, failure).toBe(true);
}

/**
 * Elements that stick out past the right edge of the viewport (each named by tag, classes and
 * width), outermost first, so a sideways-scrolling page says what causes it.
 */
export async function overflowing(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const limit = document.documentElement.clientWidth;
    const out: string[] = [];
    for (const el of Array.from(document.body.querySelectorAll('*'))) {
      const box = el.getBoundingClientRect();
      // Text drawn inside a native control (a picker's option) is not an element of its own,
      // so an element whose contents reach past the edge counts as reaching it. A box that
      // scrolls or clips on its own is skipped (its contents do not widen the page), except a
      // picker: Linux WebKit ignores overflow there (KI-89). Inputs scroll their text natively.
      const ownsOverflow =
        el.tagName !== 'SELECT' && /(auto|scroll|hidden|clip)/.test(getComputedStyle(el).overflowX);
      const inner =
        el instanceof HTMLElement && el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA';
      const reach =
        ownsOverflow || !inner ? box.right : Math.max(box.right, box.left + el.scrollWidth);
      if (box.width === 0 || reach <= limit + 0.5) continue;
      // Skip anything inside a box that scrolls on its own: it does not widen the page.
      let parent = el.parentElement;
      let contained = false;
      while (parent && parent !== document.body) {
        // An <svg> clips its own drawing but is not a scroll box: keep looking above it.
        if (parent instanceof SVGElement) {
          parent = parent.parentElement;
          continue;
        }
        const style = getComputedStyle(parent);
        if (/(auto|scroll|hidden|clip)/.test(style.overflowX)) {
          const own = parent.getBoundingClientRect();
          if (own.right <= limit + 0.5) contained = true;
          break;
        }
        parent = parent.parentElement;
      }
      if (contained) continue;
      const classes =
        typeof el.className === 'string'
          ? el.className.trim().split(/\s+/).slice(0, 4).join('.')
          : '';
      out.push(
        `${el.tagName.toLowerCase()}${classes ? `.${classes}` : ''} (right edge ${Math.round(reach)}px)`,
      );
      if (out.length >= 8) break;
    }
    // Text can spill out of a box that itself fits (a long word that will not wrap).
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node && out.length < 12; node = walker.nextNode()) {
      if (!node.textContent?.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const box = range.getBoundingClientRect();
      if (box.width === 0 || box.right <= limit + 0.5) continue;
      let parent = node.parentElement;
      let contained = false;
      while (parent && parent !== document.body) {
        if (!(parent instanceof SVGElement)) {
          const style = getComputedStyle(parent);
          if (/(auto|scroll|hidden|clip)/.test(style.overflowX)) {
            contained = parent.getBoundingClientRect().right <= limit + 0.5;
            break;
          }
        }
        parent = parent.parentElement;
      }
      if (contained) continue;
      const text = node.textContent.trim().slice(0, 40);
      out.push(
        `text "${text}" in <${node.parentElement?.tagName.toLowerCase()}> (right edge ${Math.round(box.right)}px)`,
      );
    }
    return out;
  });
}

/** Waits until the page is interactive: typing before React takes over can be lost. */
export async function ready(page: Page): Promise<void> {
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', 'true');
}
