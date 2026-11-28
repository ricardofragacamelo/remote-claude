import { describe, expect, it } from 'vitest';

import { claudeEngineHealth, ClaudeInstallationHealthCheck } from '@application/engines/claude';
import type { InstallationAnswer, InstallationFacts } from '@application/engines/claude';
import type { ClaudeInitialization } from '@domain/engines/claude';

const ENGINE = { id: 'claude', displayName: 'Claude Code' };

const initWith = (account: Partial<ClaudeInitialization['account']>): ClaudeInitialization => ({
  commands: [],
  agents: [],
  models: [],
  outputStyle: 'default',
  outputStyles: [],
  skills: [],
  account: {
    email: null,
    organization: null,
    plan: null,
    provider: 'firstParty',
    tokenSource: null,
    apiKeySource: null,
    ...account,
  },
});

const facts = (
  pathVersion: string | null,
  change: Partial<InstallationFacts> = {},
): InstallationFacts => ({
  agentSdk: { version: '0.3.277', reason: null },
  bundledCli: { version: '2.1.277', reason: null },
  pathCli: () =>
    Promise.resolve({ version: pathVersion, reason: pathVersion === null ? 'notInstalled' : null }),
  configDir: { path: '/home/me/.claude', fromEnvironment: false },
  ...change,
});

const catalog = (answer: InstallationAnswer | null) => ({ latest: () => answer });

describe('the health of the Claude extension — plan 18, B-26', () => {
  it('gives the core Claude’s words for what to do', () => {
    const health = claudeEngineHealth(ENGINE, catalog(null), facts(null), null);

    expect(health.engine).toBe('claude');
    expect(health.fixKeyOf('HEALTH_AGENT_NOT_INSTALLED')).toBe('engines.claude.health.fixInstall');
    expect(health.fixKeyOf('HEALTH_AGENT_NOT_AUTHENTICATED')).toBe(
      'engines.claude.health.fixLogin',
    );
    expect(health.checks.map((check) => check.id)).toEqual(['claude.installation']);
  });

  it('reads the login off plan 13’s last answer, and never probes for it — S-135', async () => {
    const answer = (account: Partial<ClaudeInitialization['account']>): InstallationAnswer => ({
      cliVersion: '2.1.277',
      initialization: initWith(account),
    });

    expect(await claudeEngineHealth(ENGINE, catalog(null), facts(null), null).login()).toBe(
      'unknown',
    );
    expect(await claudeEngineHealth(ENGINE, catalog(answer({})), facts(null), null).login()).toBe(
      'loginRequired',
    );
    expect(
      await claudeEngineHealth(
        ENGINE,
        catalog(answer({ email: 'me@example.com' })),
        facts(null),
        null,
      ).login(),
    ).toBe('ready');
  });
});

describe('claude.installation — plan 18, B-26', () => {
  it('says the SDK and the CLI, the PATH one and whether it differs; where things are is the operator’s', async () => {
    const check = new ClaudeInstallationHealthCheck(ENGINE, facts('2.1.200'), '/opt/sdk');

    expect(check).toMatchObject({ id: 'claude.installation', category: 'engine', engine: ENGINE });
    expect(check.timeoutMs).toBe(10_000);
    expect(await check.run()).toEqual({
      status: 'ok',
      messageKey: 'engines.claude.health.installation',
      params: { sdk: '0.3.277', cli: '2.1.277' },
      details: {
        sdk: { version: '0.3.277', reason: null },
        cli: { version: '2.1.277', reason: null },
        pathCli: { version: '2.1.200', reason: null, differs: true },
        configDirFromEnvironment: false,
      },
      operator: { details: { cliDirectory: '/opt/sdk', configDir: '/home/me/.claude' } },
    });
  });

  it('says nothing differs with no claude on PATH, or none bundled', async () => {
    const none = await new ClaudeInstallationHealthCheck(ENGINE, facts(null), null).run();
    const unbundled = await new ClaudeInstallationHealthCheck(
      ENGINE,
      facts('2.1.200', {
        agentSdk: { version: null, reason: 'notInstalled' },
        bundledCli: { version: null, reason: 'notInstalled' },
        configDir: { path: '/srv/claude', fromEnvironment: true },
      }),
      null,
    ).run();

    expect(none.details).toMatchObject({ pathCli: { differs: false } });
    expect(unbundled).toMatchObject({
      params: { sdk: '', cli: '' },
      details: { pathCli: { differs: false }, configDirFromEnvironment: true },
    });
  });
});
