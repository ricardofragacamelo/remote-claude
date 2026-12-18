import { describe, expect, it } from 'vitest';

import { MailTooLargeError } from '@application/mail';
import { MailNotConfiguredError } from '@domain/mail';
import { MailModuleWorkflowMail } from '@adapter/outbound/workflow/mail-module.workflow-mail';
import {
  EchoMailBodyRenderer,
  InMemoryUserAddressBook,
  RecordingMailSender,
} from '../../../../support/fakes/in-memory-mail';
import { SequentialIds } from '../../../../support/fakes/sequential-ids';

const MESSAGE = {
  to: 'owner@example.com',
  messageId: '<m@example.com>',
  subject: 'Done',
  markdown: '# Done',
  attachments: [],
};

function workflowMail(sender = new RecordingMailSender(), book = new InMemoryUserAddressBook()) {
  return {
    mail: new MailModuleWorkflowMail(
      sender,
      new EchoMailBodyRenderer(),
      book,
      new SequentialIds('m'),
    ),
    sender,
    book,
  };
}

/** The mail of the workflows over `mail` (plan 37, B-06). */
describe('the workflow mail over the mail module', () => {
  it('says whether mail is on, the owner’s address, and a fresh Message-ID', async () => {
    const { mail, book } = workflowMail();
    expect(mail.configured()).toBe(true);
    expect(await mail.address('auth|owner')).toBeNull();
    await book.record('auth|owner', 'owner@example.com', new Date());
    expect(await mail.address('auth|owner')).toBe('owner@example.com');
    expect(mail.messageId()).toBe('<m0001@example.com>');
    expect(workflowMail(new RecordingMailSender(false)).mail.configured()).toBe(false);
  });

  it('renders the Markdown into both parts and sends it — S-26, S-119', async () => {
    const { mail, sender } = workflowMail();
    expect(await mail.send(MESSAGE)).toEqual({ outcome: 'accepted' });
    expect(sender.sent[0]).toEqual({
      to: 'owner@example.com',
      messageId: '<m@example.com>',
      subject: 'Done',
      text: '# Done',
      html: '<p># Done</p>',
      attachments: [],
    });
  });

  it('says which failures may pass and which never do — S-16', async () => {
    const { mail, sender } = workflowMail();
    sender.answers.push(
      { outcome: 'refused', code: 550 },
      { outcome: 'unreachable', code: null },
      { outcome: 'timeout', code: null },
      { outcome: 'transient', code: 451 },
      new MailTooLargeError('text'),
      new MailNotConfiguredError(),
    );
    const results = [];
    for (let attempt = 0; attempt < 6; attempt += 1) {
      results.push(await mail.send(MESSAGE));
    }
    expect(results).toEqual([
      { outcome: 'refused', retryable: false },
      { outcome: 'unreachable', retryable: true },
      { outcome: 'timeout', retryable: true },
      { outcome: 'unreachable', retryable: true },
      { outcome: 'refused', retryable: false },
      { outcome: 'refusedByPolicy', retryable: false },
    ]);

    sender.answers.push(new Error('a bug'));
    await expect(mail.send(MESSAGE)).rejects.toThrow('a bug');
  });
});
