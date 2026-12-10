import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { en } from '../lib/i18n/en';
import { privacyPolicy, termsOfUse } from '../lib/legal';
import { LegalPage } from './legal-page';

const text = (doc: typeof privacyPolicy) =>
  [doc.intro, ...doc.sections.flatMap((s) => [...s.paragraphs, ...(s.list ?? [])])].join(' ');

describe('legal pages', () => {
  it('render every section with a heading, the date and a contact', () => {
    render(<LegalPage doc={privacyPolicy} contact="hello@omniop.test" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Privacy policy' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(
      privacyPolicy.sections.length,
    );
    expect(screen.getByText(/Last updated/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'hello@omniop.test' })).toHaveAttribute(
      'href',
      'mailto:hello@omniop.test',
    );
  });

  it('fall back to the Feedback button when no contact address is set', () => {
    render(<LegalPage doc={termsOfUse} />);
    expect(screen.getByText(/the Feedback button, once signed in/)).toBeInTheDocument();
  });

  it('keep the same promises the account page makes', () => {
    const policy = text(privacyPolicy);
    expect(policy).toContain('never used to train AI models');
    expect(policy).toContain('off unless you turn it on');
    expect(policy).toContain('Server logs: up to 30 days');
    expect(policy).toContain('download everything');
    expect(en.account.privacy.usageLearning).toBe('Help improve Omniop with how I use it');
    expect(policy).toContain(en.account.privacy.usageLearning);
    expect(text(termsOfUse)).toContain('not financial, legal or professional advice');
  });
});
