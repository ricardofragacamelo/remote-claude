import { describe, expect, it } from 'vitest';

import {
  addressDigest,
  MAIL_LIMITS,
  MailNoAddressError,
  MailNotConfiguredError,
  mailOversize,
  MailSendFailedError,
  mailSize,
  plainSubject,
  sameAddress,
  TestMailRateLimitedError,
} from '@domain/mail';
import type { MailMessage } from '@domain/mail';

const mail = (overrides: Partial<MailMessage> = {}): MailMessage => ({
  to: 'owner@example.com',
  messageId: '<m-1@example.com>',
  subject: 'Run done',
  text: 'body',
  html: '<p>body</p>',
  attachments: [],
  ...overrides,
});

describe('one mail — plan 37, B-05', () => {
  it('keeps the subject on one line: a header written in it stays text — S-14', () => {
    expect(plainSubject('Re: done\r\nBcc: x@y')).toBe('Re: done Bcc: x@y');
    expect(plainSubject('a b c\u0000d\u007fe\tf')).toBe('a b c d e f');
    expect(plainSubject('  spaced   out  ')).toBe('spaced out');
  });

  it('lets every part through at its ceiling, and refuses one byte above — S-15', () => {
    const at = 'a'.repeat(MAIL_LIMITS.bodyBytes);
    const file = {
      name: 'r.md',
      contentType: 'text/markdown',
      bytes: new Uint8Array(MAIL_LIMITS.attachmentBytes),
    };
    expect(
      mailOversize(
        mail({
          subject: 's'.repeat(MAIL_LIMITS.subjectBytes),
          text: at,
          html: at,
          attachments: Array.from({ length: MAIL_LIMITS.attachments }, () => file),
        }),
      ),
    ).toBeNull();

    expect(mailOversize(mail({ subject: 's'.repeat(MAIL_LIMITS.subjectBytes + 1) }))).toBe(
      'subject',
    );
    // Counted in bytes of UTF-8: a two-byte character at the ceiling is over it.
    expect(mailOversize(mail({ text: `${'a'.repeat(MAIL_LIMITS.bodyBytes - 1)}é` }))).toBe('text');
    expect(mailOversize(mail({ html: `${at}x` }))).toBe('html');
    expect(
      mailOversize(
        mail({
          attachments: Array.from({ length: MAIL_LIMITS.attachments + 1 }, () => ({
            ...file,
            bytes: new Uint8Array(1),
          })),
        }),
      ),
    ).toBe('attachments');
    expect(
      mailOversize(
        mail({
          attachments: [{ ...file, bytes: new Uint8Array(MAIL_LIMITS.attachmentBytes + 1) }],
        }),
      ),
    ).toBe('attachment');
  });

  it('measures a mail in bytes, every part counted', () => {
    expect(
      mailSize(
        mail({
          subject: 'é',
          text: 'ab',
          html: 'c',
          attachments: [{ name: 'a', contentType: 't', bytes: new Uint8Array(4) }],
        }),
      ),
    ).toBe(2 + 2 + 1 + 4);
  });

  it('says an address as a short digest, the same whatever its case — S-09', () => {
    expect(addressDigest('Owner@Example.com')).toBe(addressDigest(' owner@example.com '));
    expect(addressDigest('owner@example.com')).toMatch(/^[0-9a-f]{12}$/);
    expect(addressDigest('other@example.com')).not.toBe(addressDigest('owner@example.com'));
    expect(sameAddress('Owner@Example.com', 'owner@example.com')).toBe(true);
    expect(sameAddress('owner@example.com', 'other@example.com')).toBe(false);
  });

  it('names each error by its code, its key and what it interpolates', () => {
    expect(new MailNotConfiguredError()).toMatchObject({
      code: 'SERVICE_UNAVAILABLE',
      messageKey: 'mail.error.notConfigured',
    });
    expect(new MailNoAddressError()).toMatchObject({
      code: 'MAIL_NO_ADDRESS',
      messageKey: 'mail.error.noAddress',
    });
    expect(new TestMailRateLimitedError(12)).toMatchObject({
      code: 'RATE_LIMITED',
      messageKey: 'common.error.rateLimited',
      params: { scope: 'testMail', limit: 1, retryAfterSeconds: 12 },
    });
    expect(new MailSendFailedError('refused')).toMatchObject({
      code: 'SERVICE_UNAVAILABLE',
      messageKey: 'mail.error.sendFailed',
      params: { outcome: 'refused' },
      outcome: 'refused',
    });
  });
});
