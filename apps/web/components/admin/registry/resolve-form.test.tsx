import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../../lib/i18n/en';
import { stubFetch } from '../../../test/fetch-stub';
import { ResolveForm } from './resolve-form';

const t = en.registry.resolve;
const PATH = '/api/v1/admin/registry/disputes/6f1c2d1e-0000-4000-8000-00000000000a/resolve';
afterEach(() => vi.unstubAllGlobals());

const form = (onResolved = vi.fn()) =>
  render(
    <ResolveForm
      disputeId="6f1c2d1e-0000-4000-8000-00000000000a"
      field="input_price"
      onResolved={onResolved}
    />,
  );

describe('ResolveForm', () => {
  it('needs a value and the https link of the official page', async () => {
    form();
    const submit = screen.getByRole('button', { name: t.submit });
    expect(submit).toBeDisabled();
    await userEvent.type(screen.getByLabelText(t.value), '1.25');
    await userEvent.type(screen.getByLabelText(t.evidence), 'http://example.test');
    expect(submit).toBeDisabled();
    expect(screen.getByText(t.httpsOnly)).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText(t.evidence));
    await userEvent.type(screen.getByLabelText(t.evidence), 'https://ai.google.dev/pricing');
    expect(submit).toBeEnabled();
  });

  it('sends the answer and reports success', async () => {
    const { calls } = stubFetch({
      [`POST ${PATH}`]: { status: 200, body: { status: 'resolved' } },
    });
    const onResolved = vi.fn();
    form(onResolved);
    await userEvent.type(screen.getByLabelText(t.value), '1.25');
    await userEvent.type(screen.getByLabelText(t.evidence), 'https://ai.google.dev/pricing');
    await userEvent.click(screen.getByRole('button', { name: t.submit }));
    await vi.waitFor(() => expect(onResolved).toHaveBeenCalledOnce());
    expect(calls[0]?.body).toEqual({ value: '1.25', evidenceUrl: 'https://ai.google.dev/pricing' });
  });

  it('explains a value that does not fit the field', async () => {
    stubFetch({
      [`POST ${PATH}`]: {
        status: 400,
        body: { error: { code: 'invalid_value', message: 'x', requestId: 'r' } },
      },
    });
    form();
    await userEvent.type(screen.getByLabelText(t.value), 'lots');
    await userEvent.type(screen.getByLabelText(t.evidence), 'https://ai.google.dev/pricing');
    await userEvent.click(screen.getByRole('button', { name: t.submit }));
    expect(await screen.findByRole('alert')).toHaveTextContent(t.errors.invalid_value);
  });
});
