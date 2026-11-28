import { describe, expect, it } from 'vitest';

import { ENGINE_HEALTH_REASONS } from '@domain/diagnostics';
import {
  CLAUDE_HEALTH_FIXES,
  ProbeInProgressError,
  ProbeRateLimitedError,
  claudeHealthFixKey,
} from '@domain/engines/claude';
import { httpStatusFor, retryAfterFor, toErrorEnvelope } from '@shared/errors/error-catalogue';

/** Plan 18, B-06, D-14, D-17 — what of the health and of the probe is the Claude extension's. */
describe('the diagnostics of Claude’s extension — plan 18', () => {
  it('answers a second probe while one runs as a conflict, with the extension’s key', () => {
    const error = new ProbeInProgressError();

    expect(error.code).toBe('CONFLICT');
    expect(httpStatusFor(error.code)).toBe(409);
    expect(error.messageKey).toBe('engines.claude.diagnostics.probeInProgress');
    expect(error.params).toEqual({});
  });

  it('paces the probe as every other rate limit, under a scope of its own', () => {
    const envelope = toErrorEnvelope(new ProbeRateLimitedError(1, 30), 't');

    expect(envelope.error).toMatchObject({
      code: 'RATE_LIMITED',
      messageKey: 'common.error.rateLimited',
      params: { scope: 'claudeProbe', limit: 1, retryAfterSeconds: 30 },
      httpEquivalent: 429,
    });
    expect(retryAfterFor(429, envelope)).toBe(30);
  });

  it('says what to do for each neutral reason of an engine — and only for those', () => {
    expect(Object.keys(CLAUDE_HEALTH_FIXES)).toEqual([...ENGINE_HEALTH_REASONS]);
    expect(claudeHealthFixKey('HEALTH_AGENT_NOT_INSTALLED')).toBe(
      'engines.claude.health.fixInstall',
    );
    expect(claudeHealthFixKey('HEALTH_AGENT_NOT_AUTHENTICATED')).toBe(
      'engines.claude.health.fixLogin',
    );
  });
});
