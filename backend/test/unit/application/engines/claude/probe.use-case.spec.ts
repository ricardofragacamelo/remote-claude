import { describe, expect, it } from 'vitest';

import { RecordAuditEventUseCase } from '@application/audit';
import { PROBE_LIMIT, ProbeEngineUseCase } from '@application/engines/claude';
import type { ModelCheck, ModelCheckOutcome } from '@application/engines/claude';
import { LogTrailUnavailableError, OperatorRequiredError } from '@domain/diagnostics';
import { AgentTimeoutError, AgentUnavailableError } from '@domain/engine';
import { ProbeInProgressError, ProbeRateLimitedError } from '@domain/engines/claude';
import { SessionLimitReachedError } from '@domain/session';
import { FixedClock } from '../../../../support/fakes/fixed-clock';
import { ONE_OPERATOR, OPERATOR, SOMEBODY } from '../../../../support/fakes/log-buffer';
import { RecordingAuditEvents } from '../../../../support/fakes/recording-audit-events';
import { SequentialIds } from '../../../../support/fakes/sequential-ids';

const NOW = new Date('2026-11-28T12:00:00.000Z');

const ANSWER: Omit<ModelCheckOutcome, 'at'> = {
  result: 'ok',
  model: 'claude-sonnet-5',
  latencyMs: 900,
  costUsd: 0.0012,
  reason: null,
};

function setup(run: ModelCheck['run'] = () => Promise.resolve(ANSWER)) {
  const clock = new FixedClock(NOW);
  const events = new RecordingAuditEvents();
  const failures: unknown[] = [];
  const probe = new ProbeEngineUseCase(
    'claude',
    ONE_OPERATOR,
    {
      run: (model) => {
        clock.advance(1_500);
        return run(model);
      },
    },
    new RecordAuditEventUseCase(events, new SequentialIds()),
    clock,
    (error) => failures.push(error),
  );
  return { probe, clock, events, failures };
}

describe('the active probe of Claude — plan 18, B-26, D-14', () => {
  it('runs one real minimal turn for the operator, and writes result and duration to the trail — S-104', async () => {
    const { probe, events } = setup();

    const outcome = await probe.execute(OPERATOR);

    expect(outcome).toEqual({ ...ANSWER, at: new Date(NOW.getTime() + 1_500) });
    expect(events.appended).toHaveLength(1);
    expect(events.appended[0]).toMatchObject({
      kind: 'engine.diagnosticsProbed',
      subjectId: 'claude',
      details: { engine: 'claude', result: 'ok', reason: null, durationMs: 1_500 },
    });
    expect(JSON.stringify(events.appended[0])).not.toMatch(/ready|Reply/);
  });

  it('refuses whoever does not operate the installation, running nothing — S-102', async () => {
    let runs = 0;
    const { probe, events } = setup(() => {
      runs += 1;
      return Promise.resolve(ANSWER);
    });

    await expect(probe.execute(SOMEBODY)).rejects.toBeInstanceOf(OperatorRequiredError);
    expect(runs).toBe(0);
    expect(events.appended).toHaveLength(0);
  });

  it('refuses a second while one runs, and takes one again after — S-103', async () => {
    let finish: (value: Omit<ModelCheckOutcome, 'at'>) => void = () => undefined;
    const { probe } = setup(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );

    const first = probe.execute(OPERATOR);
    await expect(probe.execute(OPERATOR)).rejects.toBeInstanceOf(ProbeInProgressError);
    finish(ANSWER);
    await first;
    finish = () => undefined;
    const second = probe.execute(OPERATOR);
    finish(ANSWER);
    await expect(second).resolves.toMatchObject({ result: 'ok' });
  });

  it('paces the probes, three in ten minutes', async () => {
    const { probe, clock } = setup();

    for (let run = 0; run < PROBE_LIMIT; run += 1) {
      await probe.execute(OPERATOR);
    }

    await expect(probe.execute(OPERATOR)).rejects.toBeInstanceOf(ProbeRateLimitedError);
    await expect(probe.execute(OPERATOR)).rejects.toMatchObject({
      params: { scope: 'claudeProbe', limit: 3 },
    });
    clock.advance(10 * 60_000);
    await expect(probe.execute(OPERATOR)).resolves.toMatchObject({ result: 'ok' });
  });

  it.each([
    [new SessionLimitReachedError(1), 'sessionLimit'],
    [new AgentTimeoutError('claude', 'model-check', 'answer the test', 60_000), 'timeout'],
    [new AgentUnavailableError('claude', 'model-check'), 'unavailable'],
  ])('answers a probe that reached no answer as failed, with why — %s', async (error, reason) => {
    const { probe, events, failures } = setup(() => Promise.reject(error));

    expect(await probe.execute(OPERATOR)).toMatchObject({
      result: 'failed',
      model: null,
      costUsd: null,
      reason,
      latencyMs: 1_500,
    });
    expect(failures).toEqual([error]);
    expect(events.appended[0]?.details).toMatchObject({ result: 'failed', reason });
  });

  it('withholds the answer when the trail does not take it — and frees the next probe', async () => {
    const { probe, events } = setup();
    events.failure = new Error('trail down');

    await expect(probe.execute(OPERATOR)).rejects.toBeInstanceOf(LogTrailUnavailableError);
    events.failure = null;
    await expect(probe.execute(OPERATOR)).resolves.toMatchObject({ result: 'ok' });
  });
});
