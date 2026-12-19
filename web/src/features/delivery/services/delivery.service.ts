import { isMailStatusPayload, isWebhookAllowlistPayload } from '@remote-claude/contracts';

import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import type { MailStatus, WebhookEntry } from '../types/delivery';

/**
 * Whether this server sends mail, and the caller's own address (`GET /mail/status`, plan 37, B-07).
 *
 * @throws {AppError} the backend's refusal; `INTERNAL_ERROR` for an answer of another shape
 */
export async function fetchMailStatus(): Promise<MailStatus> {
  const payload = await api.get<unknown>('/mail/status');
  if (!isMailStatusPayload(payload)) {
    throw new AppError('INTERNAL_ERROR', 'common.error.unexpected', 'mail-status-shape');
  }
  return {
    configured: payload.configured,
    address: payload.address,
    lastTestAt: payload.lastTestAt,
  };
}

/**
 * Sends the caller a test mail (`POST /mail/test`, `202` without a body), in the language of the
 * request — the client sends its `Accept-Language`.
 *
 * @throws {AppError} `MAIL_NO_ADDRESS` (409), `RATE_LIMITED` (429), `SERVICE_UNAVAILABLE` (503)
 */
export async function sendTestMail(): Promise<void> {
  await api.post<unknown>('/mail/test', {});
}

/**
 * The webhooks of the allowlist the caller may use (`GET /webhooks/allowlist`, plan 37, B-08): their
 * names, origins, prefixes and the names of their headers — never a value.
 *
 * @throws {AppError} the backend's refusal; `INTERNAL_ERROR` for an answer of another shape
 */
export async function fetchWebhookAllowlist(): Promise<readonly WebhookEntry[]> {
  const payload = await api.get<unknown>('/webhooks/allowlist');
  if (!isWebhookAllowlistPayload(payload)) {
    throw new AppError('INTERNAL_ERROR', 'common.error.unexpected', 'webhook-allowlist-shape');
  }
  return payload.entries.map((entry) => ({
    label: entry.label,
    origin: entry.origin,
    pathPrefix: entry.pathPrefix,
    headers: entry.headers,
  }));
}
