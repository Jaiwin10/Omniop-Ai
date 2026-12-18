import type { BlueprintView, HandoffView } from '@omniop/contracts';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../lib/i18n/en';
import { stubFetch } from '../../test/fetch-stub';
import { BuildHandoff } from './handoff';
import { Markdown } from './markdown';
import { Receipt } from './receipt';

const t = en.handoff;
const PROJECT = '6f1c2d1e-0000-4000-8000-0000000000f1';
const A1 = '6f1c2d1e-0000-4000-8000-0000000000b1';
const H1 = '6f1c2d1e-0000-4000-8000-0000000000d1';
const base = `/api/v1/projects/${PROJECT}/handoffs`;
const blueprint = {
  generation: 1,
  briefVersion: 1,
  briefChanged: false,
  createdAt: '2026-12-10T10:00:00.000Z',
  assumptions: [],
  options: [
    {
      id: A1,
      title: 'Cheapest working',
      profiles: ['cheapest'],
      criterion: '',
      choices: [],
      monthlyUsd: '0.000000000',
      rangeUsd: { low: '0.000000000', high: '0.000000000' },
      notes: [],
      graph: { nodes: [], edges: [] },
    },
  ],
} as BlueprintView;
const handoff: HandoffView = {
  id: H1,
  version: 1,
  optionTitle: 'Cheapest working',
  approvedAt: '2026-12-10T09:00:00.000Z',
  approvedBy: 'Ana Founder',
  files: [
    {
      path: 'README.md',
      title: 'Read me',
      content: '# Support · Build handoff\n\nStart with the receipt.',
    },
    {
      path: 'DECISION_RECEIPT.md',
      title: 'Decision Receipt',
      content:
        '# Support · Decision Receipt\n\n## The decision\nBuild **Support**.\n\n| Part | Uses |\n|---|---|\n| Summaries | Claude Haiku 4.5 |\n',
    },
  ],
};

afterEach(() => vi.unstubAllGlobals());

describe('BuildHandoff', () => {
  it('approves an option and offers the files and downloads', async () => {
    const api = stubFetch({
      [`GET ${base}`]: { status: 200, body: { handoffs: [] } },
      [`POST ${base}`]: { status: 201, body: handoff },
    });
    render(<BuildHandoff projectId={PROJECT} view={blueprint} />);
    await userEvent.click(await screen.findByRole('button', { name: t.approve }));
    expect(api.calls.find((c) => c.method === 'POST')?.body).toEqual({ architectureId: A1 });
    expect(
      await screen.findByText(t.versionLine(1, 'Cheapest working', 'Ana Founder', 'Dec 10, 2026')),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: t.downloadZip }).getAttribute('href')).toBe(
      `${base}/${H1}/download?format=zip`,
    );
    expect(screen.getByRole('link', { name: t.downloadJson }).getAttribute('href')).toBe(
      `${base}/${H1}/download?format=json`,
    );
    expect(screen.getByRole('link', { name: t.receipt }).getAttribute('href')).toBe(
      `/projects/${PROJECT}/handoff/${H1}`,
    );
    await userEvent.selectOptions(screen.getByLabelText(t.file), 'DECISION_RECEIPT.md');
    expect(screen.getByRole('heading', { name: 'The decision' })).toBeTruthy();
  });
});

describe('Markdown', () => {
  it('approves an option of the current design after the options are designed again', async () => {
    const api = stubFetch({
      [`GET ${base}`]: { status: 200, body: { handoffs: [] } },
      [`POST ${base}`]: { status: 201, body: handoff },
    });
    const { rerender } = render(<BuildHandoff projectId={PROJECT} view={blueprint} />);
    await screen.findByRole('button', { name: t.approve });
    const NEW = '6f1c2d1e-0000-4000-8000-0000000000b9';
    const redesigned = {
      ...blueprint,
      generation: blueprint.generation + 1,
      options: blueprint.options.map((o) => ({ ...o, id: NEW })),
    } as BlueprintView;
    rerender(<BuildHandoff projectId={PROJECT} view={redesigned} />);
    await userEvent.click(screen.getByRole('button', { name: t.approve }));
    expect(api.calls.find((c) => c.method === 'POST')?.body).toEqual({ architectureId: NEW });
  });

  it('renders the handoff subset as elements, never as raw HTML', () => {
    const { container } = render(
      <Markdown
        text={
          '# Title\n\n> A note\n\n- **Bold** item with `code`\n\n| A | B |\n|---|---|\n| <script>x</script> | b \\| c |\n'
        }
      />,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Title' })).toBeTruthy();
    expect(within(screen.getByRole('list')).getByText('Bold').tagName).toBe('STRONG');
    expect(screen.getByText('code').tagName).toBe('CODE');
    expect(screen.getByRole('cell', { name: '<script>x</script>' })).toBeTruthy();
    expect(screen.getByRole('cell', { name: 'b | c' })).toBeTruthy();
    expect(container.querySelector('script')).toBeNull();
  });
});

describe('Receipt', () => {
  it('shows the decision receipt and prints it as a PDF', async () => {
    stubFetch({ [`GET ${base}/${H1}`]: { status: 200, body: handoff } });
    const print = vi.fn();
    vi.stubGlobal('print', print);
    render(<Receipt projectId={PROJECT} handoffId={H1} />);
    expect(await screen.findByRole('heading', { name: 'The decision' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: t.print }));
    expect(print).toHaveBeenCalled();
  });
});
