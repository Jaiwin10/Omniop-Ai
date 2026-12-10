import { describe, expect, it } from 'vitest';
import { createResendMailer, MailSendError, type ResendClient } from './resend';

const message = {
  to: 'Person@Example.com',
  tag: 'sign-in-code' as const,
  subject: 'Your Omniop sign-in code',
  text: 'Your code is 123456',
  html: '<p>Your code is <b>123456</b></p>',
};

function fakeClient(result: Awaited<ReturnType<ResendClient['emails']['send']>>) {
  const sent: unknown[] = [];
  const client: ResendClient = {
    emails: {
      async send(payload) {
        sent.push(payload);
        return result;
      },
    },
  };
  return { client, sent };
}

describe('Resend mailer', () => {
  it('sends from the configured address to the normalized recipient, tagged by kind', async () => {
    const { client, sent } = fakeClient({ data: { id: 'msg_1' }, error: null });
    const mailer = createResendMailer({ from: 'Omniop <hello@omniop.test>', client });
    expect(mailer.available).toBe(true);
    await mailer.send(message);
    expect(sent).toEqual([
      {
        from: 'Omniop <hello@omniop.test>',
        to: ['person@example.com'],
        subject: message.subject,
        text: message.text,
        html: message.html,
        tags: [{ name: 'kind', value: 'sign-in-code' }],
      },
    ]);
  });

  it('turns a provider error into one that never contains the message or the code', async () => {
    const { client } = fakeClient({
      data: null,
      error: { name: 'validation_error', message: 'Bad recipient person@example.com 123456' },
    });
    const mailer = createResendMailer({ from: 'Omniop <hello@omniop.test>', client });
    const failure = await mailer.send(message).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(MailSendError);
    expect(String(failure)).not.toContain('123456');
    expect(String(failure)).not.toContain('person@example.com');
    expect((failure as MailSendError).reason).toBe('validation_error');
  });

  it('turns a thrown network error into the same safe error', async () => {
    const client: ResendClient = {
      emails: {
        async send() {
          throw new Error('connect ECONNREFUSED with body Your code is 123456');
        },
      },
    };
    const failure = await createResendMailer({ from: 'a@omniop.test', client })
      .send(message)
      .catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(MailSendError);
    expect(String(failure)).not.toContain('123456');
    expect((failure as MailSendError).reason).toBe('network');
  });
});
