import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../lib/i18n/en';
import { stubFetch } from '../../test/fetch-stub';
import { type Against, CodeCheck } from './code-check';

const t = en.check;
const CODE = `import OpenAI from 'openai';
const openai = new OpenAI();
const SECRET_IDEA = 'do not send this anywhere';
export const ask = (q: string) =>
  openai.responses.create({ model: 'big-1', input: q });`;
const LOOKUP = 'GET /api/v1/models/find?name=big-1';
const facts = {
  providerId: 'openai',
  modelKey: 'big-1',
  displayName: 'Big 1',
  inputPerM: '10',
  outputPerM: '40',
};
const against = {
  title: 'Support: Cheapest',
  guards: async () => ({ maxAnswerTokens: 500, dailyUses: 5 }),
  option: {
    choices: [
      {
        componentName: 'Chat',
        model: {
          providerId: 'openai',
          modelKey: 'small-1',
          displayName: 'Small 1',
          inputPerM: '1',
          outputPerM: '4',
        },
        tokensInPerCall: 1000,
        tokensOutPerCall: 250,
      },
    ],
  },
} as unknown as Against;

afterEach(() => vi.unstubAllGlobals());

const choose = async (name: string, text: string) =>
  userEvent.upload(screen.getByLabelText(t.chooseFiles), new File([text], name), {
    applyAccept: false,
  });

describe('CodeCheck', () => {
  it('reads files here and sends nothing but the model names', async () => {
    const { calls } = stubFetch({
      [LOOKUP]: { status: 200, body: { models: { 'big-1': facts } } },
    });
    render(<CodeCheck />);
    await choose('ask.ts', CODE);
    const heading = await screen.findByRole('heading', {
      name: '1 AI call in 1 file: 1 to check.',
    });
    expect(heading).toHaveFocus();
    // Once with the finding, once in the list of calls.
    expect(screen.getAllByText('ask.ts:5')).toHaveLength(2);
    expect(calls).toEqual([
      { method: 'GET', path: '/api/v1/models/find?name=big-1', body: undefined },
    ]);
    // Without a plan nothing is compared with one.
    expect(screen.queryByText(t.limits)).not.toBeInTheDocument();
  });

  it('holds the code against the plan and offers the certain changes', async () => {
    stubFetch({ [LOOKUP]: { status: 200, body: { models: { 'big-1': facts } } } });
    render(<CodeCheck against={against} />);
    await choose('ask.ts', CODE);
    await screen.findByText(t.against('Support: Cheapest'));
    expect(screen.getByText('big-1 is not in your plan')).toBeInTheDocument();
    expect(screen.getByText(/it costs 10 times as much as Small 1/)).toBeInTheDocument();
    const limits = screen.getByText(t.limits).parentElement as HTMLElement;
    expect(within(limits).getAllByText('Not found in the code')).toHaveLength(2);

    const saved: Blob[] = [];
    vi.stubGlobal(
      'URL',
      Object.assign(URL, {
        createObjectURL: (b: Blob) => `blob:${saved.push(b)}`,
        revokeObjectURL: () => {},
      }),
    );
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await userEvent.click(screen.getByRole('button', { name: t.download('ask.ts') }));
    expect(await saved[0]?.text()).toContain(
      "{ model: 'small-1', max_output_tokens: 500, input: q }",
    );
  });

  it('copies a brief for a coding tool', async () => {
    stubFetch({});
    const user = userEvent.setup();
    render(<CodeCheck />);
    await user.click(screen.getByText(t.paste));
    await user.click(screen.getByLabelText(t.code));
    await user.paste(CODE);
    await user.click(screen.getByRole('button', { name: t.checkPasted }));
    await user.click(await screen.findByRole('button', { name: t.copyBrief }));
    expect(await navigator.clipboard.readText()).toContain('## pasted.ts:5');
    // The names could not be looked up: the page says what is missing.
    expect(screen.getByText(t.notLookedUp)).toBeInTheDocument();
  });

  it('says when there is nothing to read', async () => {
    stubFetch({});
    render(<CodeCheck />);
    await choose('photo.png', 'x');
    expect(await screen.findByText(t.nothingToRead)).toBeInTheDocument();
  });
});
