import { normalizeEmail } from '@omniop/contracts';
import { Resend } from 'resend';
import type { Mailer, MailMessage } from './mailer';

/** The part of Resend's official SDK this mailer uses; tests pass a fake. */
export type ResendClient = {
  emails: {
    send(payload: {
      from: string;
      to: string[];
      subject: string;
      text: string;
      html: string;
      tags: { name: string; value: string }[];
    }): Promise<{ data: { id: string } | null; error: { name: string; message: string } | null }>;
  };
};

/** A send that failed. Carries only Resend's error name, never the message, address or code. */
export class MailSendError extends Error {
  readonly reason: string;
  constructor(reason: string) {
    super(`Email could not be sent (${reason})`);
    this.name = 'MailSendError';
    this.reason = reason;
  }
}

const safeReason = (name: string) => (/^[a-z_]{1,40}$/.test(name) ? name : 'provider_error');

/**
 * Transactional email through Resend (resend.com), with the official SDK. `from` must be an
 * address on a domain verified in Resend. Message contents are never logged or put in errors.
 */
export function createResendMailer(options: {
  from: string;
  apiKey?: string;
  client?: ResendClient;
}): Mailer {
  const client = options.client ?? (new Resend(options.apiKey) as unknown as ResendClient);
  return {
    available: true,
    async send(message: MailMessage) {
      let result: Awaited<ReturnType<ResendClient['emails']['send']>>;
      try {
        result = await client.emails.send({
          from: options.from,
          to: [normalizeEmail(message.to)],
          subject: message.subject,
          text: message.text,
          html: message.html,
          tags: [{ name: 'kind', value: message.tag }],
        });
      } catch {
        throw new MailSendError('network');
      }
      if (result.error) throw new MailSendError(safeReason(result.error.name));
    },
  };
}
