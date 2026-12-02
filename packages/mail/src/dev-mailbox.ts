import { normalizeEmail } from '@omniop/contracts';
import type { Mailer, MailMessage } from './mailer';

export type DevMailbox = Mailer & {
  /** Messages to this address, newest first. */
  messagesFor(to: string): MailMessage[];
};

/**
 * Development and tests only: keeps the newest messages in memory instead of sending them, so a
 * developer or an end-to-end test can read a sign-in code. Configuration forbids it in production.
 */
export function createDevMailbox(options: { capacity?: number } = {}): DevMailbox {
  const capacity = options.capacity ?? 100;
  const messages: MailMessage[] = [];
  return {
    available: true,
    async send(message) {
      messages.unshift({ ...message, to: normalizeEmail(message.to) });
      messages.length = Math.min(messages.length, capacity);
    },
    messagesFor(to) {
      const address = normalizeEmail(to);
      return messages.filter((message) => message.to === address);
    },
  };
}
