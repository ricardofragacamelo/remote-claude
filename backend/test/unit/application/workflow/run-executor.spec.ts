import { describe, expect, it } from 'vitest';

import { RunLimitReachedError } from '@application/workflow';
import type { ActionOutcome, StoredRun } from '@application/workflow';
import { runErrorOf } from '@domain/workflow';
import { engineHarness, settle } from '../../../support/workflow/engine-harness';
import { CEILINGS } from '../../../support/workflow/workflows';

/** A workflow of [steps], run by hand, with [head] after its name. */
function flow(steps: string, head = ''): string {
  return `format: remote-claude/workflow@1\nname: Fluxo\ntrigger: { on: manual }\n${head}\nsteps:\n${steps}\n`;
}

const waitTurn = (reference = 's1'): ActionOutcome => ({
  kind: 'waiting',
  wait: { kind: 'turn', reference },
  session: { id: reference, conversation: { engine: 'claude', id: `c-${reference}` }, title: null },
});

function errorOf(run: StoredRun, seq?: number) {
  const entry = seq === undefined ? run.steps.at(-1) : run.steps.find((s) => s.seq === seq);
  return runErrorOf(entry?.error ?? null);
}

describe('the executor and its state machine — plan 32, B-19', () => {
  it('walks two steps with next omitted: queued → running → succeeded — S-89, S-95', async () => {
    const engine = engineHarness();
    const runId = await engine.run(
      flow('  a: { action: notify, message: m }\n  b: { action: notify, message: n }'),
    );
    const run = await engine.read(runId);

    expect(run.status).toBe('succeeded');
    expect(run.steps.map((entry) => [entry.seq, entry.step, entry.status, entry.visit])).toEqual([
      [1, 'a', 'succeeded', 1],
      [2, 'b', 'succeeded', 1],
    ]);
    expect(run.steps[0]?.output).toEqual({ step: 'a' });
    expect(run.steps.every((entry) => entry.startedAt !== null && entry.finishedAt !== null)).toBe(
      true,
    );
    expect(run.startedAt).not.toBeNull();
    expect(run.finishedAt).not.toBeNull();
    expect(run.position).toBeNull();
    expect(engine.events.moves.map((move) => move.to)).toContain('succeeded');
    expect(engine.events.moves[0]).toMatchObject({
      from: 'queued',
      to: 'running',
      reason: 'started',
    });
    expect(engine.events.ended).toHaveLength(1);
  });

  it('fails the run with the reason of next: { fail } in the record — S-90', async () => {
    const engine = engineHarness();
    const runId = await engine.run(
      flow('  a: { action: notify, message: m, next: { fail: parou } }'),
    );
    const run = await engine.read(runId);

    expect(run.status).toBe('failed');
    expect(run.summary).toBe('parou');
    expect(run.steps[0]?.status).toBe('succeeded');
  });

  it('takes the goto of the first when that holds; the otherwise is the last — S-91', async () => {
    const engine = engineHarness();
    engine.actions.notify.on('a', () => ({ kind: 'succeeded', output: { ok: true } }));
    const text = flow(
      '  a:\n    action: notify\n    message: m\n    next:\n      - when: { steps.a.output.ok: { equals: false } }\n        goto: reject\n      - when: { steps.a.output.ok: { equals: true } }\n        goto: accept\n      - goto: reject\n  reject: { action: notify, message: n, next: [{ goto: end }] }\n  accept: { action: notify, message: y }',
    );
    const run = await engine.read(await engine.run(text));

    expect(run.steps.map((entry) => entry.step)).toEqual(['a', 'accept']);

    const other = engineHarness();
    other.actions.notify.on('a', () => ({ kind: 'succeeded', output: { ok: 'maybe' } }));
    const otherwise = await other.read(await other.run(text));
    expect(otherwise.steps.map((entry) => entry.step)).toEqual(['a', 'reject']);
    expect(otherwise.status).toBe('succeeded');
  });

  it('runs a loop three times with maxVisits: 3 and follows onExhausted on the fourth — S-92', async () => {
    const engine = engineHarness();
    const runId = await engine.run(
      flow(
        '  a: { action: notify, message: m, maxVisits: 3, next: [{ goto: a }], onExhausted: { goto: b } }\n  b: { action: notify, message: n }',
      ),
    );
    const run = await engine.read(runId);

    expect(engine.actions.notify.count('a')).toBe(3);
    expect(run.steps.filter((entry) => entry.step === 'a').map((entry) => entry.visit)).toEqual([
      1, 2, 3,
    ]);
    expect(run.steps.at(-1)?.step).toBe('b');
    expect(run.status).toBe('succeeded');
  });

  it('fails with limitExceeded and params.limit maxVisits when onExhausted is absent — S-93', async () => {
    const engine = engineHarness();
    const run = await engine.read(
      await engine.run(
        flow('  a: { action: notify, message: m, maxVisits: 2, next: [{ goto: a }] }'),
      ),
    );

    expect(engine.actions.notify.count('a')).toBe(2);
    expect(run.status).toBe('failed');
    expect(errorOf(run)).toMatchObject({
      kind: 'limitExceeded',
      params: { limit: 'maxVisits', max: 2 },
      open: true,
      remediations: ['raiseLimitAndContinue', 'stop'],
    });
  });

  it('applies onError: continue goes on, goto goes there, the default fails the run — S-94', async () => {
    const failing = (): ActionOutcome => ({ kind: 'failed', error: { kind: 'deliveryFailed' } });

    const goesOn = engineHarness();
    goesOn.actions.notify.on('a', failing);
    const onward = await goesOn.read(
      await goesOn.run(
        flow(
          '  a: { action: notify, message: m, onError: continue }\n  b: { action: notify, message: n }',
        ),
      ),
    );
    expect(onward.steps.map((entry) => [entry.step, entry.status])).toEqual([
      ['a', 'failed'],
      ['b', 'succeeded'],
    ]);
    expect(errorOf(onward, 1)?.open).toBe(false);
    expect(onward.status).toBe('succeeded');

    const jumps = engineHarness();
    jumps.actions.notify.on('a', failing);
    const jumped = await jumps.read(
      await jumps.run(
        flow(
          '  a: { action: notify, message: m, onError: { goto: c } }\n  b: { action: notify, message: n }\n  c: { action: notify, message: o }',
        ),
      ),
    );
    expect(jumped.steps.map((entry) => entry.step)).toEqual(['a', 'c']);

    const fails = engineHarness();
    fails.actions.notify.on('a', failing);
    const failed = await fails.read(
      await fails.run(
        flow('  a: { action: notify, message: m }\n  b: { action: notify, message: n }'),
      ),
    );
    expect(failed.status).toBe('failed');
    expect(failed.steps).toHaveLength(1);
    expect(errorOf(failed)).toMatchObject({
      kind: 'deliveryFailed',
      messageKey: 'workflow.runError.deliveryFailed',
      remediations: ['retry', 'stop'],
      open: true,
    });
  });

  it('writes the step running before its handler is called, and a throw fails it — S-96', async () => {
    const engine = engineHarness();
    let seen: StoredRun | null = null;
    engine.actions.notify.on('a', async (context) => {
      seen = await engine.read(context.run.id);
      throw new TypeError('the session would not open');
    });
    const run = await engine.read(await engine.run(flow('  a: { action: notify, message: m }')));

    expect((seen as StoredRun | null)?.steps[0]?.status).toBe('running');
    expect(run.steps[0]?.status).toBe('failed');
    expect(errorOf(run)).toMatchObject({ kind: 'sessionFailed', params: { cause: 'TypeError' } });
  });

  it('runs one step once though two drives of the same run come together — S-97', async () => {
    const engine = engineHarness();
    engine.actions.notify.on('a', () => waitTurn());
    const workflowId = await engine.active(flow('  a: { action: notify, message: m }'));
    const { runId } = await engine.manual.start(workflowId, 'auth|owner', {}, 'web');

    await Promise.all([
      engine.executor.advance(runId as string),
      engine.executor.advance(runId as string),
      engine.executor.advance(runId as string),
    ]);

    expect(engine.actions.notify.count('a')).toBe(1);
    expect((await engine.read(runId as string)).status).toBe('waiting');
  });

  it('says a step whose action has no handler is a definition this installation cannot run', async () => {
    const engine = engineHarness();
    const run = await engine.read(await engine.run(flow('  a: { action: wait, for: 1m }')));

    expect(run.status).toBe('failed');
    expect(errorOf(run)).toMatchObject({ kind: 'definitionChanged', params: { action: 'wait' } });
  });

  it('keeps every error in the one shape, whatever the step — S-111', async () => {
    const engine = engineHarness();
    engine.actions.notify.on('a', () => ({
      kind: 'failed',
      error: { kind: 'invalidOutput', details: 'campo ausente' },
    }));
    const error = errorOf(
      await engine.read(await engine.run(flow('  a: { action: notify, message: m }'))),
    );

    expect(Object.keys(error ?? {}).sort()).toEqual(
      [
        'details',
        'diagnosis',
        'kind',
        'log',
        'messageKey',
        'open',
        'params',
        'remediations',
      ].sort(),
    );
    expect(error).toMatchObject({
      kind: 'invalidOutput',
      messageKey: 'workflow.runError.invalidOutput',
      details: 'campo ausente',
      remediations: ['retry', 'stop'],
    });
  });

  it('starts a run of concurrency: queue only when the one before ended — S-82', async () => {
    const engine = engineHarness();
    engine.actions.notify.on('a', (_context, call) =>
      call === 1 ? waitTurn() : { kind: 'succeeded', output: {} },
    );
    const workflowId = await engine.active(
      flow('  a: { action: notify, message: m }', 'limits: { concurrency: queue }'),
    );
    const first = (await engine.manual.start(workflowId, 'auth|owner', {}, 'web')).runId as string;
    const second = (await engine.manual.start(workflowId, 'auth|owner', {}, 'web')).runId as string;
    await engine.executor.advance(first);
    await engine.executor.advance(second);

    expect((await engine.read(first)).status).toBe('waiting');
    expect((await engine.read(second)).status).toBe('queued');

    await engine.executor.wake(first, { kind: 'turn', reference: 's1', data: {} });
    await settle();
    expect((await engine.read(first)).status).toBe('succeeded');
    expect((await engine.read(second)).status).toBe('succeeded');
  });
});

describe('waits and deadlines — plan 32, B-20', () => {
  it('waits in the database, with nothing armed but the deadline, and the fact wakes it — S-98, S-99', async () => {
    const engine = engineHarness();
    engine.actions.notify.on('a', () => waitTurn());
    const runId = await engine.run(
      flow('  a: { action: notify, message: m }\n  b: { action: notify, message: n }'),
    );
    const waiting = await engine.read(runId);

    expect(waiting.status).toBe('waiting');
    expect(waiting.wait).toEqual({ kind: 'turn', reference: 's1', until: null });
    expect(waiting.steps[0]).toMatchObject({ status: 'waiting', waitingFor: 'turn' });
    expect(engine.executor.armed).toBe(1); // the run's own deadline, and nothing else

    expect(await engine.executor.wake(runId, { kind: 'turn', reference: 'other', data: {} })).toBe(
      false,
    );
    expect(
      await engine.executor.wake(runId, { kind: 'turn', reference: 's1', data: { turnId: 't1' } }),
    ).toBe(true);
    const run = await engine.read(runId);
    expect(run.steps.map((entry) => [entry.step, entry.status])).toEqual([
      ['a', 'succeeded'],
      ['b', 'succeeded'],
    ]);
    expect(run.steps[0]?.output).toEqual({ turnId: 't1' });
    expect(run.wait).toBeNull();
    expect(run.status).toBe('succeeded');
    expect(engine.executor.armed).toBe(0);
  });

  it('hands the fact to the handler that waits, when it has a resume', async () => {
    const engine = engineHarness();
    engine.actions.notify.on('a', () => waitTurn());
    engine.actions.notify.resumeWith = (_context, fact) => ({
      kind: 'succeeded',
      output: { verdict: fact.data['structured'] },
    });
    const runId = await engine.run(flow('  a: { action: notify, message: m }'));
    await engine.executor.wake(runId, {
      kind: 'turn',
      reference: 's1',
      data: { structured: 'ok' },
    });

    expect((await engine.read(runId)).steps[0]?.output).toEqual({ verdict: 'ok' });
    expect(engine.actions.notify.resumes).toHaveLength(1);
  });

  it('fails the step with sessionFailed when its session closes before the turn', async () => {
    const engine = engineHarness();
    engine.actions.notify.on('a', () => waitTurn());
    const runId = await engine.run(flow('  a: { action: notify, message: m }'));
    await engine.executor.wake(runId, {
      kind: 'close',
      reference: 's1',
      data: { reason: 'crashed' },
    });
    const run = await engine.read(runId);

    expect(run.status).toBe('failed');
    expect(errorOf(run)).toMatchObject({
      kind: 'sessionFailed',
      params: { cause: 'crashed' },
      remediations: ['retry', 'resumeConversation', 'stop'],
    });
  });

  it('fails a step at the instant its timeout falls, interrupting its session — S-100', async () => {
    const engine = engineHarness();
    engine.actions.notify.on('a', () => waitTurn());
    const runId = await engine.run(flow('  a: { action: notify, message: m, timeout: 30s }'));
    expect((await engine.read(runId)).wait?.until?.toISOString()).toBe('2026-12-07T10:00:30.000Z');

    await engine.scheduler.advance(29_999);
    expect((await engine.read(runId)).status).toBe('waiting');
    await engine.scheduler.advance(1);
    const run = await engine.read(runId);

    expect(run.status).toBe('failed');
    expect(errorOf(run)).toMatchObject({ kind: 'timeout', params: { timeout: 30_000 } });
    expect(engine.sessions.interrupted).toEqual(['s1']);
  });

  it('lets one of a fact and a deadline that come at the same instant win — S-101', async () => {
    const engine = engineHarness();
    engine.actions.notify.on('a', () => waitTurn());
    const runId = await engine.run(flow('  a: { action: notify, message: m, timeout: 30s }'));

    const deadline = engine.scheduler.advance(30_000);
    const fact = engine.executor.wake(runId, { kind: 'turn', reference: 's1', data: {} });
    const [, woke] = await Promise.all([deadline, fact]);
    const run = await engine.read(runId);

    expect(run.steps).toHaveLength(1);
    expect(woke).toBe(false);
    expect(run.steps[0]?.status).toBe('failed');
    expect(engine.events.ended).toHaveLength(1);
  });
});

describe('limits and cost — plan 32, B-21', () => {
  const costly = (head: string) => flow('  a: { action: notify, message: m }', head);

  it('adds the cost of each turn to the run and to the step that opened the session — S-102', async () => {
    const engine = engineHarness();
    engine.actions.notify.on('a', () => waitTurn());
    const runId = await engine.run(costly(''));
    await engine.executor.recordCost(runId, 's1', '0.10');
    await engine.executor.recordCost(runId, 's1', '0.20');
    await engine.executor.recordCost(runId, 'not-of-the-run', '0.05');
    const run = await engine.read(runId);

    expect(run.costAmount).toBe('0.350000000');
    expect(run.steps[0]?.cost).toBe('0.300000000');
  });

  it('warns once at 80 % of maxCostUsd, however many turns pass it — S-103', async () => {
    const engine = engineHarness();
    engine.actions.notify.on('a', () => waitTurn());
    const runId = await engine.run(costly('limits: { maxCostUsd: 1 }\nnotifyOn: [budget80]'));
    await engine.executor.recordCost(runId, 's1', '0.79');
    expect(engine.events.notices).toHaveLength(0);
    await engine.executor.recordCost(runId, 's1', '0.01');
    await engine.executor.recordCost(runId, 's1', '0.05');
    await engine.executor.recordCost(runId, 's1', '0.05');

    expect(engine.events.notices.map((notice) => notice.kind)).toEqual(['budget80']);
    expect(engine.events.notices[0]).toMatchObject({ runId, workflowName: 'Fluxo', steps: 1 });
  });

  it('never stops, warns nor times out a run with no limit of cost nor of time — S-260', async () => {
    const engine = engineHarness({ ceilings: { ...CEILINGS, timeoutMs: null, maxCostUsd: null } });
    engine.actions.notify.on('a', () => waitTurn());
    const runId = await engine.run(costly('notifyOn: [budget80, runFailed]'));
    await engine.executor.recordCost(runId, 's1', '950.00');
    const run = await engine.read(runId);

    expect(run.limits).toMatchObject({ timeoutMs: null, maxCostUsd: null });
    expect(run.status).toBe('waiting');
    expect(engine.events.notices).toEqual([]);
    expect(engine.sessions.interrupted).toEqual([]);
  });

  it('stops the session at 100 % and fails the run with limitExceeded, keeping what was done — S-104', async () => {
    const engine = engineHarness();
    engine.actions.notify.on('b', () => waitTurn('s2'));
    const runId = await engine.run(
      flow(
        '  a: { action: notify, message: m }\n  b: { action: notify, message: n }',
        'limits: { maxCostUsd: 1 }\nnotifyOn: [runFailed]',
      ),
    );
    await engine.executor.recordCost(runId, 's2', '1.20');
    const run = await engine.read(runId);

    expect(engine.sessions.interrupted).toEqual(['s2']);
    expect(run.status).toBe('failed');
    expect(run.costAmount).toBe('1.200000000');
    expect(run.steps.map((entry) => entry.status)).toEqual(['succeeded', 'failed']);
    expect(errorOf(run)).toMatchObject({
      kind: 'limitExceeded',
      params: { limit: 'maxCostUsd', max: 1 },
      remediations: ['raiseLimitAndContinue', 'stop'],
    });
    expect(engine.events.notices.map((notice) => notice.kind)).toEqual(['runFailed']);
  });

  it('fails the run at its timeout, with limitExceeded and params.limit timeout — S-105', async () => {
    const engine = engineHarness();
    engine.actions.notify.on('a', () => waitTurn());
    const runId = await engine.run(costly('limits: { timeout: 1m }'));

    await engine.scheduler.advance(59_000);
    expect((await engine.read(runId)).status).toBe('waiting');
    await engine.scheduler.advance(1_000);
    const run = await engine.read(runId);

    expect(run.status).toBe('failed');
    expect(errorOf(run)).toMatchObject({
      kind: 'limitExceeded',
      params: { limit: 'timeout', max: 60_000 },
    });
    expect(engine.sessions.interrupted).toEqual(['s1']);
  });

  it('refuses the third session of maxSessions: 2 before it opens — S-106', async () => {
    const engine = engineHarness();
    const opened: number[] = [];
    engine.actions.notify.on('a', async (context, call) => {
      await context.claimSession();
      opened.push(call);
      return { kind: 'succeeded', output: {} };
    });
    const run = await engine.read(
      await engine.run(
        flow(
          '  a: { action: notify, message: m, maxVisits: 5, next: [{ goto: a }] }',
          'limits: { maxSessions: 2 }',
        ),
      ),
    );

    expect(opened).toEqual([1, 2]);
    expect(run.sessions).toBe(2);
    expect(run.status).toBe('failed');
    expect(errorOf(run)).toMatchObject({
      kind: 'limitExceeded',
      params: { limit: 'maxSessions', max: 2 },
    });
    expect(new RunLimitReachedError(2).name).toBe('RunLimitReachedError');
  });
});

describe('what a run says — plan 32, B-24', () => {
  it('asks for the notices of notifyOn only, at the states that are them — S-120', async () => {
    const engine = engineHarness();
    await engine.run(
      flow('  a: { action: notify, message: m }', 'notifyOn: [runStarted, runFinished]'),
    );

    expect(engine.events.notices.map((notice) => notice.kind)).toEqual([
      'runStarted',
      'runFinished',
    ]);
    expect(engine.events.notices[1]).toMatchObject({ steps: 1, userId: 'auth|owner' });
  });

  it('says the end once, even when a fact for it arrives again — S-122', async () => {
    const engine = engineHarness();
    engine.actions.notify.on('a', () => waitTurn());
    const runId = await engine.run(flow('  a: { action: notify, message: m }'));
    await engine.executor.wake(runId, { kind: 'turn', reference: 's1', data: {} });
    await engine.executor.wake(runId, { kind: 'turn', reference: 's1', data: {} });
    await engine.executor.advance(runId);

    expect(engine.events.ended.map((run) => run.status)).toEqual(['succeeded']);
  });
});
