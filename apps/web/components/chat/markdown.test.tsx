import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Markdown } from './markdown';

describe('Markdown', () => {
  it('renders GitHub-style tables and code', () => {
    render(
      <Markdown
        text={'| Model | Price |\n| --- | --- |\n| A | 1 |\n\n`code` and\n\n```\nblock\n```'}
      />,
    );
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'A' })).toBeInTheDocument();
    expect(screen.getByText('block')).toBeInTheDocument();
  });

  it('never renders raw HTML', () => {
    const { container } = render(
      <Markdown text={'Hi <script>alert(1)</script><img src=x onerror=alert(1)>'} />,
    );
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
  });

  it('keeps web and email links, drops script links', () => {
    render(
      <Markdown
        text={'[safe](https://ai.google.dev) [mail](mailto:a@b.test) [bad](javascript:alert(1))'}
      />,
    );
    expect(screen.getByRole('link', { name: 'safe' })).toHaveAttribute(
      'href',
      'https://ai.google.dev',
    );
    expect(screen.getByRole('link', { name: 'safe' })).toHaveAttribute(
      'rel',
      'noopener noreferrer',
    );
    expect(screen.getByRole('link', { name: 'mail' })).toHaveAttribute('href', 'mailto:a@b.test');
    expect(screen.queryByRole('link', { name: 'bad' })).toBeNull();
  });

  it('links to a plan page in the same tab, and to no other page inside Omniop', () => {
    const plan = '/projects/b3997299-fc15-40c8-829a-5f931fe30238';
    render(<Markdown text={`[Open the full plan](${plan}) [admin](/admin/system)`} />);
    const link = screen.getByRole('link', { name: 'Open the full plan' });
    expect(link).toHaveAttribute('href', plan);
    expect(link).not.toHaveAttribute('target');
    expect(screen.queryByRole('link', { name: 'admin' })).toBeNull();
  });

  it('links to the home page to start a new plan (KI-103)', () => {
    render(<Markdown text={'[Start a new plan](/)'} />);
    expect(screen.getByRole('link', { name: 'Start a new plan' })).toHaveAttribute('href', '/');
  });

  it('highlights code blocks that name a known language, and leaves the rest plain', () => {
    const { container } = render(
      <Markdown text={'```ts\nconst answer = 42; // reply\n```\n\n```\nplain text\n```'} />,
    );
    const blocks = container.querySelectorAll('pre code');
    expect(blocks[0]?.className).toContain('language-ts');
    expect(blocks[0]?.querySelector('.hljs-keyword')?.textContent).toBe('const');
    expect(blocks[0]?.querySelector('.hljs-comment')?.textContent).toBe('// reply');
    expect(blocks[0]?.textContent).toBe('const answer = 42; // reply\n');
    expect(blocks[1]?.querySelector('[class^="hljs-"]')).toBeNull();
  });

  it('keeps an unknown language as plain text', () => {
    const { container } = render(<Markdown text={'```brainfuck\n+[--->++<]>+.\n```'} />);
    expect(container.querySelector('pre code')?.textContent).toBe('+[--->++<]>+.\n');
  });
});
