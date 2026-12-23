import { execFile } from 'node:child_process';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const CODE = `import OpenAI from 'openai';
const openai = new OpenAI();
export async function answer(question) {
  while (true) {
    const reply = await openai.chat.completions.create({
      model: 'gpt-made-up-1',
      messages: [
        { role: 'system', content: \`Be kind. It is \${new Date()}.\` },
        { role: 'user', content: question },
      ],
    });
    if (reply.choices[0].message.content) return reply;
  }
}
`;

for (const theme of ['dark', 'light'] as const) {
  test(`anyone can check code without an account, in the ${theme} theme`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem('omniop-theme', t), theme);
    const sent: string[] = [];
    page.on('request', (request) => sent.push(`${request.url()} ${request.postData() ?? ''}`));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/check');
    await page.getByText('Paste code instead').click();
    await page.getByLabel('Language').selectOption('js');
    await page.getByLabel('Code', { exact: true }).fill(CODE);
    await page.getByRole('button', { name: 'Check this code' }).click();

    await expect(
      page.getByRole('heading', { name: /^1 AI call in 1 file: 2 to fix/ }),
    ).toBeFocused();
    await expect(page.getByText('This loop can call the AI without an end')).toBeVisible();
    await expect(page.getByText("gpt-made-up-1 is not in Omniop's catalogue")).toBeVisible();
    // The promise on the page: the model's name leaves this computer, the code does not.
    expect(sent.some((s) => s.includes('name=gpt-made-up-1'))).toBe(true);
    expect(sent.filter((s) => /Be%20kind|Be\+kind|Be kind/.test(s))).toEqual([]);

    await page.getByText('Use it in your terminal, coding tool or GitHub').click();
    await page.getByText('See the AI call found').click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      390,
    );
    await page.screenshot({ path: `test-results/check-phone-${theme}.png`, fullPage: true });
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
      .analyze();
    expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
  });
}

test('the downloaded check runs in a terminal, asks the same Omniop and can make changes', async ({
  request,
}) => {
  const folder = await mkdtemp(join(tmpdir(), 'omniop-check-'));
  const script = await request.get('/api/v1/omniop-check.mjs');
  expect(script.ok()).toBe(true);
  await writeFile(join(folder, 'omniop-check.mjs'), await script.body());
  await writeFile(join(folder, 'answer.js'), CODE);
  const model = {
    providerId: 'openai',
    modelKey: 'gpt-made-up-2',
    displayName: 'Made up 2',
    inputPerM: '1',
    outputPerM: '2',
  };
  await writeFile(
    join(folder, 'omniop-decision.json'),
    JSON.stringify({
      project: { title: 'Sample' },
      design: { option: { choices: [{ componentName: 'Chat', model }] } },
      stress: { inputs: { guards: { maxAnswerTokens: 300 } } },
    }),
  );
  const run = (...args: string[]) =>
    new Promise<{ code: number; out: string }>((done) => {
      const child = execFile(
        process.execPath,
        ['omniop-check.mjs', ...args],
        { cwd: folder, env: { PATH: process.env.PATH ?? '' } },
        (_, out) => done({ code: child.exitCode ?? -1, out }),
      );
    });
  const first = await run();
  expect(first.code).toBe(1);
  expect(first.out).toContain('Held against the plan "Sample".');
  expect(first.out).toContain('gpt-made-up-1 is not in your plan');
  expect(first.out).not.toContain('Model names were not looked up');

  const fixed = await run('--fix', '--json');
  const text = await readFile(join(folder, 'answer.js'), 'utf8');
  expect(text).toContain("model: 'gpt-made-up-2',\n      max_completion_tokens: 300,");
  const left = (JSON.parse(fixed.out) as { findings: { rule: string }[] }).findings;
  expect(left.map((f) => f.rule)).not.toContain('model-not-planned');
  expect(left.map((f) => f.rule)).toContain('endless-loop');
});
