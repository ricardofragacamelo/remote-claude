import { beforeEach, describe, expect, it } from 'vitest';

import { RecordAuditEventUseCase } from '@application/audit';
import {
  GetMailStatusUseCase,
  SendTestMailUseCase,
  TEST_MAIL_INTERVAL_MS,
  VerifiedAddressRecorder,
} from '@application/mail';
import type { MailText } from '@application/mail';
import { IntervalThrottle } from '@application/shared';
import { UserId } from '@domain/auth';
import {
  addressDigest,
  MailNoAddressError,
  MailNotConfiguredError,
  MailSendFailedError,
  TestMailRateLimitedError,
} from '@domain/mail';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import {
  EchoMailBodyRenderer,
  InMemoryUserAddressBook,
  RecordingMailSender,
} from '../../../support/fakes/in-memory-mail';
import { RecordingAuditEvents } from '../../../support/fakes/recording-audit-events';
import { SequentialIds } from '../../../support/fakes/sequential-ids';

const NOW = new Date('2026-12-18T10:00:00.000Z');
const OWNER = UserId.create('auth|owner');

/** Says a key and the language it was asked in, so a test sees both. */
const text: MailText = {
  language: (header) => (header?.startsWith('pt') === true ? 'pt-BR' : 'en'),
  t: (language, key) => `${language}:${key}`,
};

let book: InMemoryUserAddressBook;
let clock: FixedClock;

beforeEach(() => {
  book = new InMemoryUserAddressBook();
  clock = new FixedClock(NOW);
});

describe('the verified address — plan 37, B-04', () => {
  it('writes the first address of a user, and the same one again never — S-05, S-06', async () => {
    const recorder = new VerifiedAddressRecorder(book, clock);
    for (let request = 0; request < 100; request += 1) {
      await recorder.seen(OWNER, 'owner@example.com', NOW);
    }

    expect(book.writes).toBe(1);
    expect(await book.current(OWNER.value)).toMatchObject({
      address: 'owner@example.com',
      verifiedBy: 'identity-provider',
      firstSeenAt: NOW,
      lastSeenAt: NOW,
    });
  });

  it('takes a new address over the old one, which stops counting — S-07', async () => {
    const recorder = new VerifiedAddressRecorder(book, clock);
    await recorder.seen(OWNER, 'old@example.com', NOW);
    await recorder.seen(OWNER, 'new@example.com', new Date(NOW.getTime() + 1_000));

    expect((await book.current(OWNER.value))?.address).toBe('new@example.com');
    expect(book.writes).toBe(2);
  });

  it('ignores a token older than the one it knows, and remembers no stale answer — S-08', async () => {
    const recorder = new VerifiedAddressRecorder(book, clock);
    await recorder.seen(OWNER, 'new@example.com', new Date(NOW.getTime() + 1_000));
    await recorder.seen(OWNER, 'old@example.com', NOW);
    expect(book.writes).toBe(1);

    // Another process wrote a newer one: this process's write comes back stale, and is not kept.
    const other = new VerifiedAddressRecorder(book, clock);
    await other.seen(OWNER, 'older@example.com', new Date(NOW.getTime() + 500));
    await other.seen(OWNER, 'older@example.com', new Date(NOW.getTime() + 500));
    expect(book.writes).toBe(3);
    expect((await book.current(OWNER.value))?.address).toBe('new@example.com');
  });

  it('takes the moment it saw a token without `iat` as its time', async () => {
    await new VerifiedAddressRecorder(book, clock).seen(OWNER, 'owner@example.com', null);
    expect((await book.current(OWNER.value))?.lastSeenAt).toEqual(NOW);
  });
});

describe('the status and the test mail — plan 37, B-07', () => {
  function testMail(sender: RecordingMailSender, events = new RecordingAuditEvents()) {
    return new SendTestMailUseCase({
      sender,
      book,
      throttle: new IntervalThrottle(
        TEST_MAIL_INTERVAL_MS,
        (seconds) => new TestMailRateLimitedError(seconds),
      ),
      renderer: new EchoMailBodyRenderer(),
      text,
      trail: new RecordAuditEventUseCase(events, new SequentialIds()),
      clock,
      ids: new SequentialIds(),
    });
  }

  it('says whether mail is on, and the caller’s own address — S-10, S-36', async () => {
    const status = new GetMailStatusUseCase(new RecordingMailSender(false), book);
    expect(await status.execute(OWNER)).toEqual({
      configured: false,
      address: null,
      lastTestAt: null,
    });

    await book.record(OWNER.value, 'owner@example.com', NOW);
    await book.record('auth|other', 'other@example.com', NOW);
    await book.tested(OWNER.value, NOW);
    expect(await new GetMailStatusUseCase(new RecordingMailSender(), book).execute(OWNER)).toEqual({
      configured: true,
      address: 'owner@example.com',
      lastTestAt: NOW,
    });
  });

  it('refuses with no server, then with no address, before any slot is taken — S-39', async () => {
    await expect(
      testMail(new RecordingMailSender(false)).execute({ userId: OWNER, acceptLanguage: null }),
    ).rejects.toBeInstanceOf(MailNotConfiguredError);

    const sender = new RecordingMailSender();
    const use = testMail(sender);
    await expect(use.execute({ userId: OWNER, acceptLanguage: null })).rejects.toBeInstanceOf(
      MailNoAddressError,
    );
    await book.record(OWNER.value, 'owner@example.com', NOW);
    await expect(use.execute({ userId: OWNER, acceptLanguage: null })).resolves.toEqual({
      at: NOW,
    });
  });

  it('sends to the caller in their language, traced without the address — S-37', async () => {
    await book.record(OWNER.value, 'owner@example.com', NOW);
    const sender = new RecordingMailSender();
    const events = new RecordingAuditEvents();
    await testMail(sender, events).execute({ userId: OWNER, acceptLanguage: 'pt-BR,pt;q=0.9' });

    expect(sender.sent).toEqual([
      {
        to: 'owner@example.com',
        messageId: '<01J00000000000000000000001@example.com>',
        subject: 'pt-BR:mail.test.subject',
        text: 'pt-BR:mail.test.body',
        html: '<p>pt-BR:mail.test.body</p>',
        attachments: [],
      },
    ]);
    expect(events.appended[0]).toMatchObject({
      kind: 'mail.testSent',
      subjectLabel: addressDigest('owner@example.com'),
      details: { outcome: 'accepted' },
    });
    expect(JSON.stringify(events.appended)).not.toContain('owner@example.com');
    expect((await book.current(OWNER.value))?.lastTestAt).toEqual(NOW);
  });

  it('lets one test through every thirty seconds — S-38', async () => {
    await book.record(OWNER.value, 'owner@example.com', NOW);
    const use = testMail(new RecordingMailSender());
    await use.execute({ userId: OWNER, acceptLanguage: null });

    clock.advance(TEST_MAIL_INTERVAL_MS - 1);
    await expect(use.execute({ userId: OWNER, acceptLanguage: null })).rejects.toMatchObject({
      params: { scope: 'testMail', retryAfterSeconds: 1 },
    });
    clock.advance(1);
    await expect(use.execute({ userId: OWNER, acceptLanguage: null })).resolves.toBeDefined();
  });

  it('answers a mail the server did not take with what happened, traced — S-39', async () => {
    await book.record(OWNER.value, 'owner@example.com', NOW);
    const sender = new RecordingMailSender();
    sender.answers.push({ outcome: 'refused', code: 550 });
    const events = new RecordingAuditEvents();

    await expect(
      testMail(sender, events).execute({ userId: OWNER, acceptLanguage: null }),
    ).rejects.toEqual(new MailSendFailedError('refused'));
    expect(events.appended[0]?.details).toEqual({ outcome: 'refused' });
    expect((await book.current(OWNER.value))?.lastTestAt).toBeNull();
  });
});
