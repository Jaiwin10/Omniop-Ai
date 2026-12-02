export type MailTag = 'sign-in-code' | 'invite' | 'waitlist-confirmation';

export type MailMessage = {
  to: string;
  tag: MailTag;
  subject: string;
  text: string;
  html: string;
};

/** Sends transactional email. Implementations never log message contents. */
export interface Mailer {
  /** False when no transport is configured: callers must tell people honestly. */
  readonly available: boolean;
  send(message: MailMessage): Promise<void>;
}

export class MailUnavailableError extends Error {
  constructor() {
    super('No email transport is configured');
    this.name = 'MailUnavailableError';
  }
}

/** For production until an email provider is approved: refuses to send. */
export function createDisabledMailer(): Mailer {
  return {
    available: false,
    async send() {
      throw new MailUnavailableError();
    },
  };
}
