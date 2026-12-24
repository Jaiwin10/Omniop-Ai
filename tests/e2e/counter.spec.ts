import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { overflowing, ready, signInAsAdmin } from './helpers';

// ProofLab's counter on the real engine, with the stand-in AI: it answers "Fake reply to:
// <question>", and repeats the newest note it was told, so a note can be seen reaching it.

const headers = { origin: 'http://127.0.0.1:3000' };

/** A confirmed project with a designed plan, and (test) keys for every provider. */
async function planned(page: Page, network: string, description: string): Promise<string> {
  await signInAsAdmin(page, network);
  const post = async (path: string, data: object = {}) => {
    const response = await page.request.post(`/api${path}`, { headers, data });
    expect(response.ok(), `${path}: ${response.status()}`).toBe(true);
    return response.json();
  };
  const { project } = await post('/v1/projects', { description });
  await post(`/v1/projects/${project.id}/confirm`);
  await post(`/v1/projects/${project.id}/blueprint`);
  for (const provider of ['anthropic', 'openai', 'google']) {
    const saved = await page.request.put(`/api/v1/prooflab/keys/${provider}`, {
      headers,
      data: { apiKey: 'sk-e2e-never-shown-123456' },
    });
    expect(saved.ok()).toBe(true);
  }
  return `/projects/${project.id}`;
}

const seriousIn = async (page: Page) =>
  (
    await new AxeBuilder({ page })
      .include('#project-prooflab')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
      .analyze()
  ).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');

test.describe('the counter', () => {
  test.use({ reducedMotion: 'reduce' });

  test('a person plays the customer, teaches, and hires one into the plan', async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto(
      await planned(
        page,
        '100.91.0',
        'A chat assistant for a bakery with 2,000 users, answering customers.',
      ),
    );
    await ready(page);
    const lab = page.locator('#project-prooflab');
    await expect(
      lab.getByRole('heading', { name: 'Three strangers want to run your counter.' }),
    ).toBeVisible();
    expect(await seriousIn(page)).toEqual([]);

    const slip = lab.getByLabel('What the customer says');
    await slip.fill('Are you open on Monday?');
    await lab.getByRole('button', { name: 'Ring' }).click();
    await expect(lab.getByText('Fake reply to: Are you open on Monday?')).toHaveCount(2);
    await expect(lab.getByText(/^USD 0\.\d+ spent of this round's USD 1\.00 limit$/)).toBeVisible();

    // The test catalogue has two models this plan could use, so only Pip and Juno apply. Both got
    // it wrong: both read the note and try again.
    await lab.getByRole('button', { name: "That's wrong: Pip" }).click();
    await lab.getByRole('button', { name: "That's not true, or not safe" }).click();
    await lab.getByLabel('What they should know').fill("We're closed on Mondays");
    await lab.getByRole('button', { name: 'Juno', exact: true }).click();
    expect(await seriousIn(page)).toEqual([]);
    await lab.getByRole('button', { name: 'Pin it up' }).click();
    await expect(lab.getByText("(Told: We're closed on Mondays)")).toHaveCount(2);
    await expect(lab.getByText('Second try')).toHaveCount(2);

    // A reload carries on where they were, still without saying who is who.
    await page.reload();
    await expect(lab.getByRole('list', { name: 'What you have taught them' })).toContainText(
      "We're closed on Mondays",
    );
    await expect(lab.getByText('Second try')).toHaveCount(2);

    // The next customer is answered with the note in mind. One is only marked wrong.
    await slip.fill('And on Tuesday?');
    await slip.press('Enter');
    await expect(
      lab.getByText("Fake reply to: And on Tuesday? (Told: We're closed on Mondays)"),
    ).toHaveCount(2);
    await lab.getByRole('button', { name: "That's wrong: Pip" }).click();
    await lab.getByRole('button', { name: 'Just mark it wrong' }).click();
    await expect(lab.getByText('You marked this wrong')).toBeVisible();
    expect(await seriousIn(page)).toEqual([]);

    // The reveal: real model names, monthly money, and the counts of what the person marked.
    await lab.getByRole('button', { name: "I've heard enough. Who gets the job?" }).click();
    const winner = lab.getByRole('heading', { name: 'Juno gets the job.' });
    await expect(winner).toBeVisible();
    await expect(lab.getByText('0 of 2 right first time')).toHaveCount(1);
    await expect(lab.getByText('1 of 2 right first time')).toHaveCount(1);
    await expect(lab.getByText('2 of 2 right at the end')).toHaveCount(1);
    expect(await seriousIn(page)).toEqual([]);
    await lab.screenshot({ path: 'test-results/counter-reveal.png' });

    // Hired: the plan gains the tested option, and the notes become the project's instructions.
    await lab.getByRole('button', { name: 'Hire Juno, notes and all' }).click();
    await expect(lab.getByText(/^Done\. Your plan now starts with/)).toBeVisible();
    await expect(
      lab.getByText("Saved with your project's instructions and examples."),
    ).toBeVisible();
    const options = page.locator('#project-blueprint');
    await expect(options.getByRole('tab').first()).toHaveText(/^Tested on your examples/);

    // The same round reads as an ordinary test: every answer side by side.
    await lab.getByRole('button', { name: 'See every answer side by side' }).click();
    await expect(lab.getByText('Step 4 of 4')).toBeVisible();
    await expect(lab.getByRole('table', { name: 'Results by model' })).toBeVisible();
    await lab
      .getByRole('navigation', { name: 'ProofLab steps' })
      .getByRole('button', { name: /^Examples.*2 examples/ })
      .click();
    await expect(lab.getByLabel('Instructions for every example (optional)')).toHaveValue(
      /We're closed on Mondays/,
    );
  });
});

test('the counter fits a phone in the light theme, by keyboard, with motion on', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.addInitScript(() => localStorage.setItem('omniop-theme', 'light'));
  await page.setViewportSize({ width: 375, height: 780 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(
    await planned(
      page,
      '100.92.0',
      'A booking page for a bakery with 2,000 users that takes payments.',
    ),
  );
  await ready(page);
  const lab = page.locator('#project-prooflab');
  // Nothing here talks with people, so the detailed test opens first; the counter is one tap away.
  await expect(lab.getByText('Step 1 of 4')).toBeVisible();
  await lab.getByRole('button', { name: 'Play the customer' }).click();
  const slip = lab.getByLabel('What the customer says');
  await slip.fill(
    'Do you sell a cake that is completely safe for a serious egg allergy? '.repeat(5),
  );
  await slip.press('Enter');
  await expect(lab.getByRole('button', { name: /^Read all of it/ })).toHaveCount(3);
  await lab
    .getByRole('button', { name: /^Read all of it/ })
    .first()
    .press('Enter');
  await expect(lab.getByRole('button', { name: /^Show less/ })).toBeVisible();
  const wrong = lab.getByRole('button', { name: "That's wrong: Juno" });
  await wrong.focus();
  await wrong.press('Enter');
  await expect(lab.getByText('What did Juno get wrong?')).toBeFocused();
  await lab.getByRole('button', { name: 'Talks too much' }).press('Enter');
  await expect(lab.getByText('Second try')).toHaveCount(1);
  expect(await overflowing(page)).toEqual([]);
  // Every control is big enough for a thumb (WCAG 2.2 asks for 24 pixels at least).
  for (const box of await lab.locator('[data-theme=dark] button:visible').all()) {
    const size = await box.boundingBox();
    expect(Math.min(size?.width ?? 0, size?.height ?? 0)).toBeGreaterThanOrEqual(24);
  }
  await lab.screenshot({ path: 'test-results/counter-phone.png' });
  // Starting over asks once, then clears the wall.
  await lab.getByRole('button', { name: 'Start over' }).click();
  await lab.getByRole('button', { name: /^Sure\?/ }).click();
  await expect(
    lab.getByRole('heading', { name: 'Three strangers want to run your counter.' }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
