import { describe, expect, it } from 'vitest';

import { EngineHealthCheck } from '@adapter/outbound/health/engines.check';
import type { EngineHealthExtension, EngineLogin } from '@application/diagnostics';
import type { EngineSelfDescription } from '@application/session';
import { EngineId } from '@domain/engine';
import { TEST_CAPABILITIES } from '../../../../fakes/engine/test-capabilities';

const LABEL = { id: 'acme', displayName: 'Acme Agent' };

function description(change: Partial<EngineSelfDescription> = {}): EngineSelfDescription {
  return {
    engine: EngineId.create('acme'),
    displayName: 'Acme Agent',
    state: 'available',
    reason: null,
    version: '2.0.0',
    authenticated: true,
    capabilities: TEST_CAPABILITIES,
    components: { binary: { version: '2.0.0', reason: null }, library: null },
    ...change,
  };
}

function extension(login: EngineLogin = 'unknown'): EngineHealthExtension {
  return {
    engine: 'acme',
    fixKeyOf: (reason) =>
      reason === 'HEALTH_AGENT_NOT_INSTALLED'
        ? 'engines.acme.health.fixInstall'
        : 'engines.acme.health.fixLogin',
    login: () => Promise.resolve(login),
    checks: [],
  };
}

const check = (
  change: Partial<EngineSelfDescription>,
  ext: EngineHealthExtension | null = extension(),
) => new EngineHealthCheck({ describe: () => Promise.resolve(description(change)) }, LABEL, ext);

describe('one item per engine, from describe() — plan 18, B-26', () => {
  it('is named by the engine, in its own category, with the engine’s time', () => {
    const item = check({});

    expect(item).toMatchObject({ id: 'engine:acme', category: 'engine', engine: LABEL });
    expect(item.timeoutMs).toBe(10_000);
  });

  it('is ok, installed and signed in, as describe() says', async () => {
    expect(await check({}).run()).toEqual({
      status: 'ok',
      messageKey: 'diagnostics.check.engine',
      params: { agent: 'Acme Agent', version: '2.0.0' },
      details: { state: 'available', version: '2.0.0', authenticated: true, login: 'ready' },
    });
  });

  it('fails not installed, with the extension’s "how to install" — S-100', async () => {
    expect(
      await check({
        version: null,
        state: 'unavailable',
        reason: 'engine.error.notInstalled',
      }).run(),
    ).toEqual({
      status: 'fail',
      reason: 'HEALTH_AGENT_NOT_INSTALLED',
      fixKey: 'engines.acme.health.fixInstall',
      params: { agent: 'Acme Agent', version: '' },
      details: { state: 'unavailable', version: null, authenticated: true },
    });
  });

  it('fails unavailable for another cause, saying the cause', async () => {
    expect(
      await check({ state: 'unavailable', reason: 'engine.error.securityUnmet' }).run(),
    ).toMatchObject({
      status: 'fail',
      messageKey: 'diagnostics.check.engineUnavailable',
      details: { cause: 'engine.error.securityUnmet' },
    });
  });

  it('fails not signed in when describe() can tell — S-101', async () => {
    expect(await check({ authenticated: false }).run()).toMatchObject({
      status: 'fail',
      reason: 'HEALTH_AGENT_NOT_AUTHENTICATED',
      fixKey: 'engines.acme.health.fixLogin',
      details: { login: 'loginRequired' },
    });
  });

  it('asks the extension’s login check when describe() cannot tell — S-135', async () => {
    expect(await check({ authenticated: null }, extension('loginRequired')).run()).toMatchObject({
      status: 'fail',
      reason: 'HEALTH_AGENT_NOT_AUTHENTICATED',
      fixKey: 'engines.acme.health.fixLogin',
    });
    expect(await check({ authenticated: null }, extension('ready')).run()).toMatchObject({
      status: 'ok',
      messageKey: 'diagnostics.check.engine',
    });
  });

  it('is ok, login unknown, when nobody can tell — and without an extension, says no fix', async () => {
    expect(await check({ authenticated: null }).run()).toMatchObject({
      status: 'ok',
      messageKey: 'diagnostics.check.engineLoginUnknown',
      details: { login: 'unknown' },
    });
    expect(await check({ authenticated: null }, null).run()).toMatchObject({
      messageKey: 'diagnostics.check.engineLoginUnknown',
    });
    const bare = await check({ version: null }, null).run();
    expect(bare).toMatchObject({ reason: 'HEALTH_AGENT_NOT_INSTALLED' });
    expect(bare).not.toHaveProperty('fixKey');
  });
});
