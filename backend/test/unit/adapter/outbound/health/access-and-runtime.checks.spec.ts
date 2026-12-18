import { describe, expect, it } from 'vitest';

import { AllowlistHealthCheck, IdentityHealthCheck } from '@adapter/outbound/health/access.checks';
import {
  GatewayHealthCheck,
  MailHealthCheck,
  PushHealthCheck,
  SessionsHealthCheck,
} from '@adapter/outbound/health/runtime.checks';
import type { AllowlistInspection, SessionCensus } from '@application/diagnostics';

const inspector = (inspection: AllowlistInspection) => ({
  inspect: () => Promise.resolve(inspection),
});

describe('the allowlist — plan 18, B-25', () => {
  it('is ok when the file reads and every root is there', async () => {
    const outcome = await new AllowlistHealthCheck(
      inspector({ readable: true, roots: [{ path: '/w', users: ['a'], present: true }] }),
    ).run();

    expect(outcome).toEqual({
      status: 'ok',
      messageKey: 'diagnostics.check.allowlist',
      params: { roots: 1 },
    });
  });

  it('fails when the file no longer reads, the problems for the operator — S-93', async () => {
    const outcome = await new AllowlistHealthCheck(
      inspector({ readable: false, roots: [], problems: ['roots: expected an array'] }),
    ).run();

    expect(outcome).toEqual({
      status: 'fail',
      reason: 'HEALTH_ALLOWLIST_INVALID',
      operator: { details: { problems: ['roots: expected an array'] } },
    });
  });

  it('warns of a missing root, naming it to its users and to the operator only — S-94', async () => {
    const outcome = await new AllowlistHealthCheck(
      inspector({
        readable: true,
        roots: [
          { path: '/gone-a', users: ['auth|a', 'auth|b'], present: false },
          { path: '/gone-b', users: ['auth|a'], present: false },
          { path: '/here', users: ['auth|c'], present: true },
        ],
      }),
    ).run();

    expect(outcome).toMatchObject({
      status: 'warn',
      reason: 'HEALTH_ALLOWLIST_ROOT_MISSING',
      params: { missing: 2 },
      operator: { params: { names: '/gone-a, /gone-b' } },
    });
    expect(outcome.owned?.get('auth|a')).toEqual({ params: { names: '/gone-a, /gone-b' } });
    expect(outcome.owned?.get('auth|b')).toEqual({ params: { names: '/gone-a' } });
    expect(outcome.owned?.has('auth|c')).toBe(false);
  });
});

describe('the identity provider — plan 18, B-25', () => {
  it('is ok when the discovery answers, the issuer and the keys’ age for the operator', async () => {
    const outcome = await new IdentityHealthCheck({
      probe: () => Promise.resolve({ reachable: true, issuer: 'https://id', keysAgeMs: 61_400 }),
    }).run();

    expect(outcome).toEqual({
      status: 'ok',
      messageKey: 'diagnostics.check.identity',
      operator: { details: { issuer: 'https://id', keysAgeSeconds: 61 } },
    });
  });

  it('fails when it does not — S-97', async () => {
    const outcome = await new IdentityHealthCheck({
      probe: () => Promise.resolve({ reachable: false, issuer: 'https://id', keysAgeMs: null }),
    }).run();

    expect(outcome).toEqual({
      status: 'fail',
      reason: 'HEALTH_IDENTITY_UNREACHABLE',
      operator: { details: { issuer: 'https://id', keysAgeSeconds: null } },
    });
  });
});

describe('the sessions — plan 18, B-25', () => {
  const census = (size: number, capacity: number, owners: readonly string[]): SessionCensus => ({
    capacity,
    perSessionBytes: 256 * 1024 ** 2,
    size: () => size,
    owners: () => owners,
  });

  it('is ok one below the ceiling — S-95', async () => {
    const outcome = await new SessionsHealthCheck(census(2, 3, ['a', 'a'])).run();

    expect(outcome).toMatchObject({
      status: 'ok',
      messageKey: 'diagnostics.check.sessions',
      params: { live: 2, limit: 3 },
      operator: { details: { perSessionMegabytes: 256, bySubject: { a: 2 } } },
    });
    expect(outcome.owned?.get('a')).toEqual({ details: { mine: 2 } });
  });

  it('warns at the ceiling, with the ceiling and the use — S-95', async () => {
    const outcome = await new SessionsHealthCheck(census(3, 3, ['a', 'b', 'a'])).run();

    expect(outcome).toMatchObject({
      status: 'warn',
      reason: 'HEALTH_SESSIONS_AT_LIMIT',
      params: { live: 3, limit: 3 },
      operator: { details: { bySubject: { a: 2, b: 1 } } },
    });
  });
});

describe('the gateway and the push — plan 18, B-25', () => {
  it('counts the sockets, the detail for the operator', async () => {
    const outcome = await new GatewayHealthCheck({
      census: () => ({ connections: 3, authenticated: 2, attachedSessions: 1 }),
    }).run();

    expect(outcome).toEqual({
      status: 'ok',
      messageKey: 'diagnostics.check.gateway',
      params: { connections: 3 },
      operator: { details: { connections: 3, authenticated: 2, attachedSessions: 1 } },
    });
  });

  it('warns when the push credential is missing — S-96', async () => {
    expect(await new PushHealthCheck({ isConfigured: () => Promise.resolve(false) }).run()).toEqual(
      {
        status: 'warn',
        reason: 'HEALTH_PUSH_UNCONFIGURED',
      },
    );
    expect(await new PushHealthCheck({ isConfigured: () => Promise.resolve(true) }).run()).toEqual({
      status: 'ok',
      messageKey: 'diagnostics.check.push',
    });
  });
});

describe('the mail check — plan 37, B-07', () => {
  it('is neutral when mail is off, green when the password reads, red when it does not — S-40', async () => {
    const check = (readiness: 'off' | 'ready' | 'passwordUnreadable') =>
      new MailHealthCheck({ readiness: () => Promise.resolve(readiness) }).run();

    expect(await check('off')).toEqual({
      status: 'skipped',
      messageKey: 'diagnostics.check.mailOff',
    });
    expect(await check('ready')).toEqual({ status: 'ok', messageKey: 'diagnostics.check.mail' });
    expect(await check('passwordUnreadable')).toEqual({
      status: 'fail',
      reason: 'HEALTH_MAIL_PASSWORD_UNREADABLE',
    });
    expect(new MailHealthCheck({ readiness: () => Promise.resolve('off') })).toMatchObject({
      id: 'mail',
      category: 'server',
    });
  });
});
