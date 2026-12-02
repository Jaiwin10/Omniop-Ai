import { describe, expect, it } from 'vitest';
import {
  createDevMailbox,
  createDisabledMailer,
  type MailMessage,
  MailUnavailableError,
} from './index';

const message = (to: string, subject: string): MailMessage => ({
  to,
  tag: 'invite',
  subject,
  text: subject,
  html: `<p>${subject}</p>`,
});

describe('development mailbox', () => {
  it("returns a recipient's messages newest first, however the address is spelled", async () => {
    const mailbox = createDevMailbox();
    await mailbox.send(message('ana@x.com', 'first'));
    await mailbox.send(message('ben@x.com', 'for someone else'));
    await mailbox.send(message(' Ana@X.com', 'second'));
    expect(mailbox.available).toBe(true);
    expect(mailbox.messagesFor('ANA@x.com ').map((m) => m.subject)).toEqual(['second', 'first']);
  });

  it('keeps only the newest messages up to its capacity', async () => {
    const mailbox = createDevMailbox({ capacity: 2 });
    for (const subject of ['one', 'two', 'three'])
      await mailbox.send(message('ana@x.com', subject));
    expect(mailbox.messagesFor('ana@x.com').map((m) => m.subject)).toEqual(['three', 'two']);
  });
});

describe('disabled mailer', () => {
  it('says it is unavailable and refuses to send', async () => {
    const mailer = createDisabledMailer();
    expect(mailer.available).toBe(false);
    await expect(mailer.send(message('ana@x.com', 'x'))).rejects.toBeInstanceOf(
      MailUnavailableError,
    );
  });
});
