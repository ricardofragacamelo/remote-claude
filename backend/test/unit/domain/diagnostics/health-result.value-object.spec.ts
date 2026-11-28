import { describe, expect, it } from 'vitest';

import { aggregateHealth, isProblem, viewOfOutcome } from '@domain/diagnostics';
import type { HealthOutcome, HealthStatus } from '@domain/diagnostics';

const FALLBACK = 'diagnostics.reason.checkCrashed';

describe('aggregateHealth — S-86', () => {
  it.each<[readonly HealthStatus[], string]>([
    [[], 'ok'],
    [['ok', 'ok'], 'ok'],
    [['ok', 'warn'], 'warn'],
    [['warn', 'fail', 'ok'], 'fail'],
    [['ok', 'timeout'], 'fail'],
    [['skipped', 'unknown', 'ok'], 'ok'],
    [['skipped', 'warn', 'unknown'], 'warn'],
  ])('%j is %s — skipped and unknown lower nothing', (statuses, verdict) => {
    expect(aggregateHealth(statuses)).toBe(verdict);
  });
});

describe('isProblem', () => {
  it.each<[HealthStatus, boolean]>([
    ['ok', false],
    ['skipped', false],
    ['unknown', false],
    ['warn', true],
    ['fail', true],
    ['timeout', true],
  ])('%s → %s', (status, problem) => {
    expect(isProblem(status)).toBe(problem);
  });
});

describe('viewOfOutcome — D-09, S-108', () => {
  const outcome: HealthOutcome = {
    status: 'warn',
    reason: 'HEALTH_ALLOWLIST_ROOT_MISSING',
    params: { missing: 2 },
    details: { everybody: true },
    operator: { params: { names: '/a, /b' }, details: { pid: 42 } },
    owned: new Map([['auth|owner', { params: { names: '/a' }, details: { mine: 1 } }]]),
  };

  it('shows somebody else only what everybody sees', () => {
    expect(viewOfOutcome(outcome, { subject: 'auth|other', operator: false }, FALLBACK)).toEqual({
      status: 'warn',
      reason: 'HEALTH_ALLOWLIST_ROOT_MISSING',
      messageKey: 'diagnostics.reason.allowlistRootMissing',
      fixKey: 'diagnostics.fix.allowlistRootMissing',
      params: { missing: 2 },
      details: { everybody: true },
    });
  });

  it('shows the owner what is theirs', () => {
    const view = viewOfOutcome(outcome, { subject: 'auth|owner', operator: false }, FALLBACK);

    expect(view.params).toEqual({ missing: 2, names: '/a' });
    expect(view.details).toEqual({ everybody: true, mine: 1 });
  });

  it('shows the operator what reveals the machine, over what is their own', () => {
    const view = viewOfOutcome(outcome, { subject: 'auth|owner', operator: true }, FALLBACK);

    expect(view.params).toEqual({ missing: 2, names: '/a, /b' });
    expect(view.details).toEqual({ everybody: true, mine: 1, pid: 42 });
  });

  it('says the check’s own sentence, and its own fix over the reason’s', () => {
    expect(
      viewOfOutcome(
        { status: 'fail', reason: 'HEALTH_AGENT_NOT_INSTALLED', fixKey: 'engines.x.health.fix' },
        { subject: 's', operator: false },
        FALLBACK,
      ),
    ).toEqual({
      status: 'fail',
      reason: 'HEALTH_AGENT_NOT_INSTALLED',
      messageKey: 'diagnostics.reason.agentNotInstalled',
      fixKey: 'engines.x.health.fix',
      params: {},
    });
    expect(
      viewOfOutcome(
        { status: 'ok', messageKey: 'diagnostics.check.database' },
        { subject: 's', operator: true },
        FALLBACK,
      ),
    ).toEqual({ status: 'ok', messageKey: 'diagnostics.check.database', params: {} });
  });

  it('falls back when the check named nothing to say', () => {
    expect(
      viewOfOutcome({ status: 'unknown' }, { subject: 's', operator: false }, FALLBACK),
    ).toEqual({ status: 'unknown', messageKey: FALLBACK, params: {} });
  });
});
