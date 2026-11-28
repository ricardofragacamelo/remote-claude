import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  HealthRunRateLimitedError,
  LogCursorInvalidError,
  LogFollowLimitError,
  LogTrailUnavailableError,
  OperatorRequiredError,
} from '@domain/diagnostics';
import { DomainError } from '@domain/shared';
import { httpStatusFor, retryAfterFor, toErrorEnvelope } from '@shared/errors/error-catalogue';

/** The rows of the catalogue of doc 04 — the source of truth, written before the code (B-06). */
function documentedStatuses(): Map<string, number> {
  const doc = readFileSync(
    path.join(import.meta.dirname, '../../../../../docs/architecture/shared/04-errors-and-http.md'),
    'utf8',
  );

  return new Map(
    [...doc.matchAll(/^\| `([A-Z_]+)` \| (\d{3}) \|/gm)].map((row) => [
      row[1] ?? '',
      Number(row[2]),
    ]),
  );
}

/** Plan 18, B-06 — the refusals of the logs and of the health, before the use cases that raise them. */
describe('the refusals of diagnostics — plan 18, B-06', () => {
  it.each([
    [new OperatorRequiredError(), 'FORBIDDEN', 403, 'diagnostics.error.operatorRequired', {}],
    [new LogCursorInvalidError(), 'INVALID_INPUT', 400, 'diagnostics.error.invalidCursor', {}],
    [
      new LogFollowLimitError(4, 'connection'),
      'DIAG_LOG_FOLLOW_LIMIT',
      429,
      'diagnostics.error.followLimit',
      { limit: 4, scope: 'connection' },
    ],
    [
      new HealthRunRateLimitedError(6, 10),
      'RATE_LIMITED',
      429,
      'common.error.rateLimited',
      { scope: 'health', limit: 6, retryAfterSeconds: 10 },
    ],
    [
      new LogTrailUnavailableError(new Error('database down')),
      'SERVICE_UNAVAILABLE',
      503,
      'diagnostics.error.trailUnavailable',
      { retryAfterSeconds: 5 },
    ],
  ])('%s is %s, %i, with its key and parameters', (error, code, status, messageKey, params) => {
    expect(error).toBeInstanceOf(DomainError);
    expect(error.code).toBe(code);
    expect(httpStatusFor(error.code)).toBe(status);
    expect(error.messageKey).toBe(messageKey);
    expect(error.params).toEqual(params);
    expect(error.name).toBe(error.constructor.name);
    expect(toErrorEnvelope(error, 't').error.httpEquivalent).toBe(status);
  });

  it('says which ceiling a follow went past — the connection’s or the server’s', () => {
    const server = new LogFollowLimitError(64, 'server');

    expect(server.limit).toBe(64);
    expect(server.scope).toBe('server');
    expect(server.message).toContain('server');
  });

  it('gives the follow limit and the health rate a wait to come back at, like every 429', () => {
    const follow = toErrorEnvelope(new LogFollowLimitError(4, 'server'), 't');
    const health = toErrorEnvelope(new HealthRunRateLimitedError(6, 10), 't');

    expect(retryAfterFor(follow.error.httpEquivalent, follow)).toBeGreaterThan(0);
    expect(retryAfterFor(health.error.httpEquivalent, health)).toBe(10);
  });

  it('keeps what the trail said, for the log, and never in the parameters', () => {
    const cause = new Error('database down');
    const error = new LogTrailUnavailableError(cause);

    expect(error.cause).toBe(cause);
    expect(JSON.stringify(error.params)).not.toContain('database');
  });

  it('carries the new code with the status doc 04 declares, written before the code', () => {
    expect(documentedStatuses().get('DIAG_LOG_FOLLOW_LIMIT')).toBe(
      httpStatusFor('DIAG_LOG_FOLLOW_LIMIT'),
    );
  });

  it('never echoes who asked, nor a line of the log, in a refusal', () => {
    for (const error of [new OperatorRequiredError(), new LogCursorInvalidError()]) {
      expect(error.params).toEqual({});
    }
  });
});
