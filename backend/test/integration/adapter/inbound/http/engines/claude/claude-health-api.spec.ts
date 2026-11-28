import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { BUNDLED_CLI_VERSION } from '@adapter/outbound/engines/claude/cli-version';
import { MODEL_CHECK } from '@application/engines/claude';
import type { ModelCheck, ModelCheckOutcome } from '@application/engines/claude';
import { startPostgres } from '../../../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../../../support/identity/identity-server';
import { startTestApp, SUBJECT } from '../../../../../../support/app/test-app';
import { waitFor } from '../../../../../../support/app/wait-for';
import type { TestApp } from '../../../../../../support/app/test-app';

type Answer = Omit<ModelCheckOutcome, 'at'>;

const ANSWER: Answer = {
  result: 'ok',
  model: 'claude-sonnet-5',
  latencyMs: 10,
  costUsd: 0.000123,
  reason: null,
};

/**
 * A test of the connection the suite holds open until it says so — what a second click arriving
 * while the first probe runs needs (S-103) — standing where the SDK's turn would be.
 */
class GatedModelCheck implements ModelCheck {
  private release: (answer: Answer) => void = () => undefined;
  runs = 0;

  run(): Promise<Answer> {
    this.runs += 1;
    return new Promise((resolve) => {
      this.release = resolve;
    });
  }

  answer(): void {
    this.release(ANSWER);
  }
}

/**
 * The Claude extension's part of the health, through the real application, on a machine whose SDK
 * pins no CLI (S-100), and its active probe, one at a time and paced (S-103) — plan 18, B-26.
 */
describe('the Claude engine in the health of the installation — plan 18, B-26', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let harness: TestApp;
  let operator: string;
  const check = new GatedModelCheck();

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    harness = await startTestApp(
      database.url,
      identity,
      (builder) =>
        builder
          .overrideProvider(BUNDLED_CLI_VERSION)
          .useValue(null)
          .overrideProvider(MODEL_CHECK)
          .useValue(check),
      undefined,
      { RC_OPERATOR_SUBS: SUBJECT },
    );
    operator = await identity.accessToken({ subject: SUBJECT });
  });

  afterAll(async () => {
    await harness.close();
    await identity.stop();
    await database.stop();
  });

  const http = (): request.Agent => request(harness.app.getHttpServer());
  const probe = () =>
    http().post('/engines/claude/diagnostics/probe').set('authorization', `Bearer ${operator}`);

  it('fails the engine’s item when its CLI is not there, with Claude’s "how to install" — S-100', async () => {
    const response = await http()
      .get('/diagnostics/health')
      .set('authorization', `Bearer ${operator}`);
    const item = response.body.items.find((each: { id: string }) => each.id === 'engine:claude');

    expect(response.status).toBe(200);
    expect(response.body.status).toBe('fail');
    expect(item).toMatchObject({
      category: 'engine',
      engine: { id: 'claude', displayName: 'Claude Code' },
      status: 'fail',
      reason: 'HEALTH_AGENT_NOT_INSTALLED',
      messageKey: 'diagnostics.reason.agentNotInstalled',
      fixKey: 'engines.claude.health.fixInstall',
      params: { agent: 'Claude Code', engine: 'claude' },
    });
  });

  it('refuses a second probe while the first runs, and answers the first — S-103', async () => {
    const first = probe().then((response) => response);
    await waitFor(
      'the first probe running',
      () => Promise.resolve(check.runs),
      (runs) => runs === 1,
    );

    const second = await probe();
    expect(second.status).toBe(409);
    expect(second.body.error).toMatchObject({
      code: 'CONFLICT',
      messageKey: 'engines.claude.diagnostics.probeInProgress',
    });

    check.answer();
    const answered = await first;
    expect(answered.status).toBe(200);
    expect(answered.body).toMatchObject({
      result: 'ok',
      costUsd: '0.000123',
      model: 'claude-sonnet-5',
    });
  });

  it('paces the probes, with Retry-After', async () => {
    for (let run = 0; run < 2; run += 1) {
      const pending = probe().then((response) => response);
      await waitFor(
        'the probe running',
        () => Promise.resolve(check.runs),
        (runs) => runs === run + 2,
      );
      check.answer();
      expect((await pending).status).toBe(200);
    }

    const refused = await probe();
    expect(refused.status).toBe(429);
    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);
    expect(refused.body.error).toMatchObject({
      code: 'RATE_LIMITED',
      params: { scope: 'claudeProbe', limit: 3 },
    });
  });
});
