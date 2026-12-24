import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { overflowing, ready, signInAsAdmin } from './helpers';

// The API runs the development stand-in for extraction (AI_PROVIDER=fake): a keyword-based brief,
// never a real model.

// Accessibility scans below read colours: with motion reduced nothing is mid-fade when they run,
// as in quality.spec.ts (an entrance fade once measured as low contrast).
test.use({ reducedMotion: 'reduce' });

test('a person describes a project, answers, edits and confirms it', async ({ page }) => {
  // One walk through the whole product: about 18 seconds in Chromium, over 30 in WebKit on CI.
  test.setTimeout(90_000);
  await signInAsAdmin(page, '100.90.0');
  await page.goto('/');
  await ready(page);
  await page
    .getByRole('textbox')
    .fill('A support assistant for 2,000 users that summarises tickets and takes payments.');
  await page.getByRole('textbox').press('Enter');

  // Planning carries on in the chat: it opens with the first questions, not a form.
  await expect(page).toHaveURL(/\/chat\/[0-9a-f-]{36}$/);
  await ready(page);
  await expect(page.getByText(/To work out what it will cost/)).toBeVisible();
  await expect(page.getByText(/just show me the options/)).toBeVisible();
  expect(await overflowing(page)).toEqual([]);
  await page.getByRole('link', { name: 'Open the full plan' }).click();
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]{36}$/);

  // What Omniop understood, with origins.
  const understood = page.getByRole('region', { name: "Here's what I understood" });
  await expect(understood.getByText('2,000', { exact: true })).toBeVisible();
  await expect(understood.getByText('You said').first()).toBeVisible();

  // Do I even need AI?
  const components = page.getByRole('region', { name: 'Do I even need AI?' });
  await expect(
    components.getByRole('region', { name: 'Needs AI' }).getByText('Summaries'),
  ).toBeVisible();
  await expect(
    components.getByRole('region', { name: 'Conventional software' }).getByText('Payments'),
  ).toBeVisible();

  // Nothing serious for assistive technology on the filled page.
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze();
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);

  // Answer one question and skip the rest.
  const questions = page.getByRole('region', { name: 'A few questions' });
  await questions.getByRole('radio', { name: 'Yes' }).check({ force: true });
  // People click the visible "Skip" label; its checkbox is visually hidden behind a 44 px target.
  const skips = await questions.getByRole('checkbox', { name: /^Skip: (?!Will it handle)/ }).all();
  const names = await Promise.all(skips.map((box) => box.getAttribute('aria-label')));
  for (const name of names) {
    await page.locator('label', { has: page.getByRole('checkbox', { name: name ?? '' }) }).click();
  }
  await questions.getByRole('button', { name: 'Save answers' }).click();
  await expect(page.getByRole('region', { name: 'A few questions' })).toHaveCount(0);
  await expect(understood.getByText('You answered')).toBeVisible();

  // Edit a fact; it is marked as edited.
  await understood.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('People per month').fill('5000');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(understood.getByText('5,000', { exact: true })).toBeVisible();
  await expect(understood.getByText('You edited')).toBeVisible();

  await page.getByRole('button', { name: 'Confirm requirements' }).click();
  await expect(page.getByText('Requirements confirmed.', { exact: false })).toBeVisible();
  await page.reload();
  await expect(page.getByText('Confirmed · v3')).toBeVisible();

  // Architecture options from the registry: a rule per option, estimates and evidence links.
  const options = page.getByRole('region', { name: 'Architecture options' });
  await options.getByRole('button', { name: 'Design architecture options' }).click();
  await expect(options.getByRole('tab').first()).toHaveAttribute('aria-selected', 'true');
  await expect(options.getByText('estimate').first()).toBeVisible();
  await expect(options.getByRole('list', { name: 'Connections' })).toBeVisible();
  // The answer comes first: the person is taken to it, and one choice moves the whole page.
  const atAGlance = page.getByRole('region', { name: 'Your plan at a glance' });
  await expect(atAGlance.getByRole('heading', { name: 'Your plan at a glance' })).toBeFocused();
  await expect(atAGlance.getByText(/a month for [\d,]+ people/)).toBeVisible();
  const menu = page.getByRole('navigation', { name: 'Parts of this plan' });
  await expect(menu.getByRole('link', { name: 'At a glance' })).toHaveAttribute(
    'aria-current',
    'location',
  );
  await menu.getByRole('link', { name: 'Costs and margins' }).click();
  await expect(page.getByRole('heading', { name: 'Running costs and margins' })).toBeInViewport();
  const summaryAxe = await new AxeBuilder({ page })
    .include('#project-summary')
    .include('nav[aria-label="Parts of this plan"]')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze();
  expect(
    summaryAxe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
  ).toEqual([]);
  const model = options.locator('a[href^="/models/"]').first();
  await expect(model).toBeVisible();
  const designed = await new AxeBuilder({ page })
    .include('#project-blueprint ~ *')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze();
  expect(
    designed.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
  ).toEqual([]);
  // Stack Watch: watch an option; with an unchanged catalog nothing affects it.
  const watchPanel = page.getByRole('region', { name: 'Watch for changes' });
  await watchPanel.getByRole('button', { name: 'Watch this option' }).click();
  await expect(watchPanel.getByText('No changes affect this option.')).toBeVisible();
  await watchPanel.getByRole('button', { name: 'Check now' }).click();
  await expect(watchPanel.getByText(/Last checked/)).toBeVisible();
  await expect(watchPanel.getByText('No changes affect this option.')).toBeVisible();
  const watchAxe = await new AxeBuilder({ page })
    .include('#project-watch ~ *')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze();
  expect(
    watchAxe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
  ).toEqual([]);

  // Unit economics: the person's own price and hosting; break-even recalculates as they type.
  const money = page.getByRole('region', { name: 'Running costs and margins' });
  await money.getByLabel('Price per paying customer each month (USD)').fill('15');
  await money.getByLabel('Hosting and database each month (USD)').fill('40');
  await expect(money.getByText(/You break even at about [\d,]+ people a month\./)).toBeVisible();
  await expect(money.getByRole('table', { name: /Monthly running cost/ })).toBeVisible();
  await money.getByRole('button', { name: 'Save figures' }).click();
  await expect(money.getByText('Saved.')).toBeVisible();
  const economicsAxe = await new AxeBuilder({ page })
    .include('#project-economics ~ *')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze();
  expect(
    economicsAxe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
  ).toEqual([]);
  // ChronoTwin: the bill through 10,000 months; a limit brings a bad month down and is kept.
  const twin = page.getByRole('region', { name: 'ChronoTwin: stress-test the bill' });
  await expect(twin.getByText(/^Your plan says USD [\d,.]+ a month\./)).toBeVisible();
  await twin.getByRole('button', { name: 'Switch on the best mix' }).click();
  await expect(twin.getByText(/^With these limits a bad month goes from USD/)).toBeVisible();
  for (const part of [
    'How your app behaves',
    'The next 12 months',
    'Your busiest minute',
    'If a provider goes down',
  ]) {
    await twin.getByRole('heading', { name: part }).click();
  }
  await twin.getByLabel('Your limit: calls a minute').first().fill('1000');
  await expect(twin.getByText(/^Enough, even in the busiest minute\./)).toBeVisible();
  await twin.getByRole('button', { name: 'Save stress test' }).click();
  await expect(twin.getByText(/^Saved\./)).toBeVisible();
  const twinAxe = await new AxeBuilder({ page })
    .include('#project-twin')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze();
  expect(
    twinAxe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
  ).toEqual([]);

  // ProofLab: a key (checked and hidden), private examples, a run on a model with a key, measured
  // results. The fake provider replies "Fake reply to: <example>".
  // It runs as four steps; examples come first and need no key, then a key, models, results.
  const lab = page.getByRole('region', { name: 'Test on your own examples' });
  await lab.getByRole('button', { name: 'Detailed test' }).click();
  const steps = lab.getByRole('navigation', { name: 'ProofLab steps' });
  await expect(lab.getByText('Step 1 of 4')).toBeVisible();
  await expect(lab.getByRole('button', { name: 'Draft examples from my project' })).toBeVisible();
  await lab.getByLabel('Example 1').fill('Capital of France?');
  await lab.getByLabel('How to check the answer 1').selectOption('contains');
  await lab.getByLabel('Must include (separate with commas) 1').fill('France');
  await lab.getByRole('button', { name: 'Save examples' }).click();
  // Saving moves on: to the key step, or straight to models when the workspace already has keys
  // (this admin workspace keeps its keys between runs).
  await expect(steps.getByRole('button', { name: /^Examples.*1 example/ })).toBeVisible();
  await expect(lab.getByText(/^Step [23] of 4$/)).toBeVisible();
  for (const provider of ['anthropic', 'openai', 'google']) {
    await steps.getByRole('button', { name: /^Key/ }).click();
    await expect(lab.getByText('Step 2 of 4')).toBeVisible();
    await lab.getByLabel('Provider', { exact: true }).selectOption(provider);
    await lab.getByLabel('API key', { exact: true }).fill('sk-e2e-never-shown-123456');
    await lab.getByRole('button', { name: 'Check and save key' }).click();
    await expect(steps.getByRole('button', { name: /^Key.*keys?/ })).not.toContainText('Add a key');
  }
  await expect(lab.getByText('sk-e2e-never-shown-123456')).toHaveCount(0);
  await steps.getByRole('button', { name: /^Models/ }).click();
  await expect(lab.getByText('Step 3 of 4')).toBeVisible();
  // The options here use a model Omniop cannot run yet, so compare two that it can.
  const another = lab.getByLabel('Add another model to compare');
  for (let n = 0; n < 2; n++) {
    const model = await another.locator('option').nth(1).getAttribute('value');
    await another.selectOption(model ?? '');
  }
  await lab.getByRole('button', { name: 'Run test' }).click();
  await expect(lab.getByText('Step 4 of 4')).toBeVisible();
  const summary = lab.getByRole('table', { name: 'Results by model' });
  await expect(summary.getByText('1 of 1')).toHaveCount(2);
  await expect(lab.getByText('Finished.')).toBeVisible();
  // Both answers sit together under the example and what was expected of them.
  const answers = lab.getByRole('region', { name: 'Answers side by side' });
  await expect(answers.getByText('Must include: France.')).toBeVisible();
  await expect(answers.getByText('Fake reply to: Capital of France?')).toHaveCount(2);
  await expect(answers.getByText('2 of 2 models correct')).toBeVisible();
  // The person's own mark wins over the automatic check, in the answers and in the totals.
  await answers
    .getByRole('button', { name: /^Mark wrong/ })
    .last()
    .click();
  await expect(answers.getByText('1 of 2 models correct')).toBeVisible();
  await expect(answers.getByText('Marked by you')).toBeVisible();
  await expect(summary.getByText('0 of 1')).toBeVisible();
  await lab.screenshot({ path: 'test-results/prooflab-desktop.png' });
  // The model that did best goes into the plan: a first option, "Tested on your examples".
  await lab.getByRole('button', { name: /^Use .+ in my plan$/ }).click();
  await expect(lab.getByText(/^Done\. Your plan now starts with/)).toBeVisible();
  await expect(options.getByRole('tab').first()).toHaveText(/^Tested on your examples/);
  await expect(lab.getByRole('button', { name: 'Remove from my plan' })).toBeVisible();
  // The verdict in monthly money, at the plan's own scale, with every model's wrong answers.
  await expect(
    lab.getByRole('table', { name: 'Monthly cost and wrong answers by model' }),
  ).toBeVisible();
  // The answer marked wrong earns help: a model the person ran suggests a clearer instruction
  // (the stand-in always suggests the same one), and saving it re-runs only that example.
  const help = lab.getByRole('region', { name: 'When answers go wrong' });
  await help.getByRole('button', { name: 'Suggest a clearer instruction' }).click();
  await expect(help.getByText('The stand-in AI always suggests this instruction.')).toBeVisible();
  await expect(help.getByLabel('New instruction (edit it as you like)')).toHaveValue(
    'Answer in one short sentence and name the country.',
  );
  await lab.screenshot({ path: 'test-results/prooflab-advice.png' });
  await help.getByRole('button', { name: 'Save it and re-run the wrong example' }).click();
  // The new run has no wrong answer, so the help goes; then it finishes.
  await expect(help).toHaveCount(0);
  await expect(lab.getByText('Finished.')).toBeVisible();
  await expect(lab.getByRole('region', { name: 'Scoreboard' })).toBeVisible();
  // The editor shows the saved instruction, so it can never save the old one back.
  await steps.getByRole('button', { name: /^Examples/ }).click();
  await expect(lab.getByLabel('Instructions for every example (optional)')).toHaveValue(
    'Answer in one short sentence and name the country.',
  );
  // Open-ended answers: the person marks three, then an AI they ran suggests the fourth (the
  // stand-in marks everything correct) and says how often it agreed with them.
  for (const [n, text] of [
    [2, 'My parcel is late'],
    [3, 'My lamp arrived broken'],
  ] as const) {
    await lab.getByRole('button', { name: 'Add an example' }).click();
    await lab.getByLabel(`Example ${n}`, { exact: true }).fill(text);
    await lab.getByLabel(`How to check the answer ${n}`).selectOption('review');
  }
  await lab.getByRole('button', { name: 'Save examples' }).click();
  await expect(steps.getByRole('button', { name: /^Examples.*3 examples/ })).toBeVisible();
  await steps.getByRole('button', { name: /^Models/ }).click();
  await lab.getByRole('button', { name: 'Run test' }).click();
  await expect(lab.getByText('Finished.')).toBeVisible();
  const marks = lab.getByRole('region', { name: 'Let AI suggest the remaining marks' });
  await expect(
    marks.getByText(/^Mark 3 answers yourself below first \(0 of 3 done\)/),
  ).toBeVisible();
  const open = answers.getByRole('button', { name: /^Mark correct: .+, example [23]$/ });
  for (let n = 0; n < 3; n++) {
    await open.nth(n).click();
    await expect(open.nth(n)).toHaveAttribute('aria-pressed', 'true');
  }
  await marks.getByLabel('What makes an answer good?').fill('Repeats what the customer said');
  await marks.getByRole('button', { name: 'Suggest marks' }).click();
  await expect(
    marks.getByText(/ agreed with you on 3 of the 3 answers you marked\.$/),
  ).toBeVisible();
  await lab.screenshot({ path: 'test-results/prooflab-ai-marks.png' });
  await marks.getByRole('button', { name: /^Accept the suggestion for/ }).click();
  await expect(marks).toHaveCount(0);
  await expect(answers.getByText('AI suggestion you accepted')).toBeVisible();
  await expect(summary.getByText('3 of 3')).toHaveCount(2);
  // Every test so far stays readable, and an earlier one can be opened again.
  await lab.getByText('Your tests so far (3)').click();
  await lab.screenshot({ path: 'test-results/prooflab-history.png' });
  await lab
    .getByRole('button', { name: /^Open the test of/ })
    .last()
    .click();
  await expect(lab.getByText(/^You are looking at an earlier test, from/)).toBeVisible();
  await expect(summary.getByText('0 of 1')).toBeVisible();
  await lab.getByRole('button', { name: 'Back to the latest' }).click();
  await expect(summary.getByText('3 of 3')).toHaveCount(2);
  const labAxe = await new AxeBuilder({ page })
    .include('#project-prooflab ~ *')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze();
  expect(
    labAxe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
  ).toEqual([]);
  // Build handoff: approve an option, read the receipt, download the package, open the print page.
  const handoff = page.getByRole('region', { name: 'Hand off to build' });
  await handoff.getByRole('button', { name: 'Approve and create the package' }).click();
  await expect(handoff.getByText(/^Version 1 · /)).toBeVisible();
  await expect(handoff.getByRole('heading', { name: 'The decision' })).toBeVisible();
  const [zip] = await Promise.all([
    page.waitForEvent('download'),
    handoff.getByRole('link', { name: 'Download all files (.zip)' }).click(),
  ]);
  expect(zip.suggestedFilename()).toMatch(/-handoff-v1\.zip$/);
  const handoffAxe = await new AxeBuilder({ page })
    .include('#project-handoff ~ *')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze();
  expect(
    handoffAxe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
  ).toEqual([]);

  // ArchCompiler: the code is held against this plan and its saved limits, in the browser.
  const codeCheck = page.getByRole('region', { name: 'ArchCompiler: check the code' });
  await codeCheck.getByLabel('Choose files').setInputFiles({
    name: 'ask.py',
    mimeType: 'text/x-python',
    buffer: Buffer.from(
      'from openai import OpenAI\nclient = OpenAI()\nclient.responses.create(model="not-planned-1", input=q)\n',
    ),
  });
  await expect(codeCheck.getByText('not-planned-1 is not in your plan')).toBeVisible();
  await expect(codeCheck.getByRole('heading', { name: 'Your planned limits' })).toBeVisible();
  const projectUrl = page.url();
  await handoff.getByRole('link', { name: 'Open the printable decision receipt' }).click();
  await expect(
    page.getByRole('heading', { name: 'What Omniop does not know (To decide)' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save as PDF or print' })).toBeVisible();
  await page.goto(projectUrl);

  // Feedback from any page, through the header button.
  await page.getByRole('button', { name: 'Feedback', exact: true }).click();
  const feedbackDialog = page.getByRole('dialog', { name: 'Send feedback' });
  await feedbackDialog
    .getByLabel('What worked, what confused you, or what is missing?')
    .fill('The handoff is useful.');
  await feedbackDialog.getByRole('button', { name: 'Send feedback' }).click();
  await expect(feedbackDialog.getByText('Thank you. The Omniop team will read it.')).toBeVisible();
  await feedbackDialog.getByRole('button', { name: 'Close' }).click();

  // On a phone the page never scrolls sideways; the diagram scrolls inside its own box.
  await page.setViewportSize({ width: 390, height: 844 });
  await options.screenshot({ path: 'test-results/blueprint-phone.png' });
  await money.screenshot({ path: 'test-results/economics-phone.png' });
  await twin.screenshot({ path: 'test-results/twin-phone.png' });
  await watchPanel.screenshot({ path: 'test-results/watch-phone.png' });
  await handoff.screenshot({ path: 'test-results/handoff-phone.png' });
  await lab.screenshot({ path: 'test-results/prooflab-phone.png' });
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(
    wide,
    `the page scrolls sideways; too wide: ${(await overflowing(page)).join(', ') || 'only content inside scroll boxes'}`,
  ).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.reload();
  // Choosing a model in ProofLab designed the options again; the choice stays after a reload.
  await expect(options.getByText('Design 2, from requirements v3.')).toBeVisible();
  await expect(options.getByRole('tab').first()).toHaveText(/^Tested on your examples/);
  await expect(money.getByLabel('Price per paying customer each month (USD)')).toHaveValue('15');

  // The linked conversation carries the description and what Omniop understood.
  await page.getByRole('link', { name: 'Discuss in chat' }).click();
  await expect(page.getByText(/Here's what I understood/)).toBeVisible();
});
