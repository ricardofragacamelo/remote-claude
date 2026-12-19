import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  fetchMailStatus,
  fetchWebhookAllowlist,
  sendTestMail,
} from '@/features/delivery/services/delivery.service';
import {
  TEST_MAIL_INTERVAL_SECONDS,
  testMailFailureOf,
  waitAfter,
} from '@/features/delivery/lib/test-mail-outcome';
import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the mail and the webhooks, as the service reads them — plan 37, B-15', () => {
  it('reads the mail status', async () => {
    const get = vi
      .spyOn(api, 'get')
      .mockResolvedValue({ configured: true, address: 'me@example.com', lastTestAt: null });
    await expect(fetchMailStatus()).resolves.toEqual({
      configured: true,
      address: 'me@example.com',
      lastTestAt: null,
    });
    expect(get).toHaveBeenCalledWith('/mail/status');
  });

  it('refuses a status of another shape as the unexpected error', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ configured: 'yes' });
    await expect(fetchMailStatus()).rejects.toMatchObject({
      code: 'INTERNAL_ERROR',
      messageKey: 'common.error.unexpected',
    });
  });

  it('sends the test mail', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue(undefined);
    await expect(sendTestMail()).resolves.toBeUndefined();
    expect(post).toHaveBeenCalledWith('/mail/test', {});
  });

  it('reads the webhooks — names, never values — and refuses another shape', async () => {
    const entry = {
      label: 'CI',
      origin: 'https://ci.example.com',
      pathPrefix: '/h/',
      headers: ['X-Token'],
    };
    const get = vi.spyOn(api, 'get').mockResolvedValueOnce({ entries: [entry] });
    await expect(fetchWebhookAllowlist()).resolves.toEqual([entry]);
    expect(get).toHaveBeenCalledWith('/webhooks/allowlist');

    get.mockResolvedValueOnce({ entries: 'none' });
    await expect(fetchWebhookAllowlist()).rejects.toMatchObject({ code: 'INTERNAL_ERROR' });
  });
});

describe('how a test mail ended — plan 37, B-15, S-94', () => {
  const refusal = (code: string, params: Record<string, unknown> = {}) =>
    new AppError(code, `mail.error.${code}`, 'trace', params);

  it('reads a 429 with the wait it asks for, rounded up, and thirty seconds without one', () => {
    expect(testMailFailureOf(refusal('RATE_LIMITED', { retryAfterSeconds: 12.2 }))).toEqual({
      kind: 'rateLimited',
      retryAfterSeconds: 13,
    });
    expect(testMailFailureOf(refusal('RATE_LIMITED', { retryAfterSeconds: 0 }))).toEqual({
      kind: 'rateLimited',
      retryAfterSeconds: TEST_MAIL_INTERVAL_SECONDS,
    });
    expect(testMailFailureOf(refusal('RATE_LIMITED', { retryAfterSeconds: '5' }))).toEqual({
      kind: 'rateLimited',
      retryAfterSeconds: TEST_MAIL_INTERVAL_SECONDS,
    });
  });

  it('keeps any other refusal with its own words', () => {
    const error = refusal('MAIL_NO_ADDRESS');
    expect(testMailFailureOf(error)).toEqual({ kind: 'refused', error });
  });

  it('waits thirty seconds after a mail taken, what a 429 said after one, nothing after a refusal', () => {
    expect(waitAfter({ kind: 'sent' })).toBe(30);
    expect(waitAfter({ kind: 'rateLimited', retryAfterSeconds: 7 })).toBe(7);
    expect(waitAfter({ kind: 'refused', error: refusal('SERVICE_UNAVAILABLE') })).toBe(0);
  });
});
