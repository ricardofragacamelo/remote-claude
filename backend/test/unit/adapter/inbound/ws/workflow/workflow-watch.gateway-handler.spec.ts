import { describe, expect, it } from 'vitest';
import type { Envelope } from '@remote-claude/contracts';

import {
  WORKFLOW_WATCHES_PER_CONNECTION,
  WorkflowWatchHandler,
  WorkflowWatchHub,
  workflowUnwatchHandler,
} from '@adapter/inbound/ws/workflow/workflow-watch.gateway-handler';
import type { WsCommandContext } from '@adapter/inbound/ws/ws-command';
import { WorkflowRunWatchers } from '@application/workflow';
import type { StoredRun, WorkflowRunRepository } from '@application/workflow';
import { UserId } from '@domain/auth';
import { WorkflowRunForbiddenError, WorkflowRunNotFoundError } from '@domain/workflow';
import { ConnectionRegistry } from '@infra/websocket/connection-registry';
import type { Sendable } from '@infra/websocket/connection-registry';
import { EventBuffer } from '@infra/websocket/event-buffer';
import { FrameBuilder } from '@infra/websocket/frame-builder';
import { SessionHub } from '@infra/websocket/session-hub';
import { RateLimitedError } from '@shared/errors/rate-limited.error';
import {
  WORKFLOW_NOW,
  WORKFLOW_OWNER,
  aRun,
  aStep,
} from '../../../../../support/builders/workflow.builder';
import { FixedClock } from '../../../../../support/fakes/fixed-clock';
import { RecordingLogger } from '../../../../../support/fakes/recording-logger';
import { SequentialIds } from '../../../../../support/fakes/sequential-ids';

function socket(): Sendable & { sent: Envelope[] } {
  const sent: Envelope[] = [];
  return {
    sent,
    send: (data: string) => sent.push(JSON.parse(data) as Envelope),
    close: () => undefined,
  };
}

function storedRun(overrides: Partial<StoredRun> = {}): StoredRun {
  return {
    ...aRun('wf-1', 'v-1', { id: 'run-1' }),
    origin: 'native',
    status: 'running',
    position: null,
    costAmount: '0',
    sessions: 0,
    summary: null,
    startedAt: WORKFLOW_NOW,
    finishedAt: null,
    rowVersion: 1,
    steps: [],
    items: [],
    remediations: [],
    decisions: [],
    wait: null,
    ...overrides,
  };
}

function hub() {
  const registry = new ConnectionRegistry();
  const log = new RecordingLogger();
  const one = socket();
  const two = socket();
  registry.register('c1', one);
  registry.register('c2', two);
  const frames = new FrameBuilder(new FixedClock(new Date(0)), new SequentialIds());
  const sessions = new SessionHub(registry, new EventBuffer(), frames, log.logger);
  const watchers = new WorkflowRunWatchers();
  const theHub = new WorkflowWatchHub(
    watchers,
    registry,
    frames,
    sessions,
    new FixedClock(WORKFLOW_NOW),
    log.logger,
  );
  return { hub: theHub, watchers, registry, one, two, log };
}

const context = (payload: Record<string, unknown>, connectionId = 'c1', user = WORKFLOW_OWNER) =>
  ({
    connectionId,
    userId: UserId.create(user),
    frame: { v: 1, id: 'f1', kind: 'command', type: 'workflow.watch', ts: '', payload } as Envelope,
  }) as unknown as WsCommandContext;

describe('the live runs — plan 32, B-30', () => {
  it('sends a watch of one run its changes, on its own seq, in the shape of run@1 — S-154', () => {
    const { hub: h, one, two } = hub();
    const watchId = h.watch('c1', WORKFLOW_OWNER, 'run-1');
    h.watch('c2', WORKFLOW_OWNER, 'run-other');
    const error = {
      kind: 'timeout',
      messageKey: 'workflow.runError.timeout',
      params: {},
      details: null,
      log: null,
      diagnosis: null,
      remediations: ['retry', 'stop'],
      open: true,
    };
    const run = storedRun({
      steps: [aStep(1), aStep(2, { status: 'failed', error })],
      remediations: [
        {
          id: 'r1',
          errorSeq: 2,
          action: 'pause',
          text: null,
          by: WORKFLOW_OWNER,
          from: 'web',
          at: WORKFLOW_NOW,
          outcome: 'applied',
        },
      ],
    });
    h.changed({ run, steps: [2], remediation: true });

    expect(one.sent.map((frame) => [frame.type, frame.seq])).toEqual([
      ['workflow.runUpdated', 1],
      ['workflow.stepUpdated', 2],
      ['workflow.errorRaised', 3],
      ['workflow.remediationApplied', 4],
    ]);
    expect(one.sent[0]?.payload).toMatchObject({
      watchId,
      run: { id: 'run-1', status: 'running' },
    });
    expect(one.sent[1]?.payload).toMatchObject({
      runId: 'run-1',
      step: { seq: 2, status: 'failed' },
    });
    expect(one.sent[2]?.payload).toMatchObject({ seq: 2, error: { kind: 'timeout', open: true } });
    expect(one.sent[3]?.payload).toMatchObject({ remediation: { action: 'pause', from: 'web' } });
    expect(two.sent).toEqual([]);
  });

  it('sends each batch a transition moved, in the shape of run@1 — plan 34, S-38', () => {
    const { hub: h, one } = hub();
    h.watch('c1', WORKFLOW_OWNER, 'run-1');
    const batch = {
      loop: 'each',
      loopSeq: 1,
      index: 1,
      label: 'fase 3',
      labelOrigin: 'user' as const,
      value: 'fase 3',
      status: 'verifying' as const,
      attempts: 0,
      visits: 1,
      startedAt: WORKFLOW_NOW,
      finishedAt: null,
      handoff: null,
      verification: null,
      commit: null,
    };
    const run = storedRun({ items: [{ ...batch, index: 0, status: 'done' }, batch] });
    h.changed({ run, steps: [], remediation: false, items: [{ loopSeq: 1, index: 1 }] });

    expect(one.sent.map((frame) => frame.type)).toEqual([
      'workflow.runUpdated',
      'workflow.itemUpdated',
    ]);
    expect(one.sent[1]?.payload).toMatchObject({
      runId: 'run-1',
      item: {
        loop: 'each',
        index: 1,
        label: 'fase 3',
        status: 'verifying',
        startedAt: WORKFLOW_NOW.toISOString(),
      },
    });
  });

  it('sends a watch of every run of its user theirs, and nobody else’s — S-155', () => {
    const { hub: h, one, two } = hub();
    h.watch('c1', WORKFLOW_OWNER, null);
    h.watch('c2', 'auth|other', null);
    h.changed({ run: storedRun(), steps: [], remediation: false });
    h.changed({
      run: storedRun({ steps: [aStep(1, { error: { open: false } })] }),
      steps: [1],
      remediation: true,
    });

    expect(one.sent.map((frame) => frame.type)).toEqual([
      'workflow.runUpdated',
      'workflow.runUpdated',
      'workflow.stepUpdated',
    ]);
    expect(two.sent).toEqual([]);

    h.definitionChanged({
      userId: WORKFLOW_OWNER,
      workflowId: 'wf-1',
      change: 'activated',
      version: 2,
    });
    h.definitionChanged({
      userId: 'auth|nobody',
      workflowId: null,
      change: 'paused',
      version: null,
    });
    expect(one.sent.at(-1)).toMatchObject({
      type: 'workflow.definitionChanged',
      payload: { workflowId: 'wf-1', change: 'activated', version: 2 },
    });
  });

  it('stops at the first unwatch, says nothing to a closed socket, and lets go of what a gone one held — S-158', () => {
    const { hub: h, registry, one, watchers } = hub();
    const watchId = h.watch('c1', WORKFLOW_OWNER, null);
    h.watch('c1', WORKFLOW_OWNER, 'run-1');

    expect(h.unwatch('c1', watchId)).toBe(true);
    expect(h.unwatch('c1', watchId)).toBe(false);
    expect(h.countOf('c1')).toBe(1);

    registry.remove('c1');
    h.changed({ run: storedRun(), steps: [], remediation: false });
    expect(one.sent).toEqual([]);
    expect(h.release('c1')).toBe(1);
    expect(watchers.size).toBe(0);
    expect(h.release('c1')).toBe(0);
  });
});

describe('workflow.watch and workflow.unwatch — plan 32, B-30', () => {
  const runs = (run: StoredRun | null) =>
    ({ read: () => Promise.resolve(run) }) as unknown as WorkflowRunRepository;

  it('acknowledges the watch with its id and replays nothing — S-157', async () => {
    const { hub: h, one, log } = hub();
    const handler = new WorkflowWatchHandler({
      hub: h,
      runs: runs(storedRun()),
      logger: log.logger,
    });
    const outcome = await handler.handle(context({ runId: 'run-1' }));
    outcome.publish();

    expect(outcome.ack.type).toBe('workflow.watching');
    expect(outcome.then).toEqual([]);
    expect(one.sent).toEqual([]);
    expect((await handler.handle(context({}))).ack.payload['watchId']).toEqual(expect.any(String));
  });

  it('refuses the run of somebody else, and one that does not exist — S-156', async () => {
    const { hub: h, log } = hub();
    await expect(
      new WorkflowWatchHandler({
        hub: h,
        runs: runs(storedRun({ userId: 'auth|other' })),
        logger: log.logger,
      }).handle(context({ runId: 'run-1' })),
    ).rejects.toBeInstanceOf(WorkflowRunForbiddenError);
    await expect(
      new WorkflowWatchHandler({ hub: h, runs: runs(null), logger: log.logger }).handle(
        context({ runId: 'run-9' }),
      ),
    ).rejects.toBeInstanceOf(WorkflowRunNotFoundError);
    expect(h.countOf('c1')).toBe(0);
  });

  it('holds no more than its share of watches on one connection', async () => {
    const { hub: h, log } = hub();
    const handler = new WorkflowWatchHandler({ hub: h, runs: runs(null), logger: log.logger });
    for (let index = 0; index < WORKFLOW_WATCHES_PER_CONNECTION; index += 1) {
      await handler.handle(context({}));
    }
    await expect(handler.handle(context({}))).rejects.toBeInstanceOf(RateLimitedError);
  });

  it('acknowledges an unwatch twice, the watch gone at the first — S-158', async () => {
    const { hub: h, log } = hub();
    const watchId = h.watch('c1', WORKFLOW_OWNER, null);
    const unwatch = workflowUnwatchHandler(h, log.logger);
    const frame = (id: string) =>
      ({
        connectionId: 'c1',
        userId: UserId.create(WORKFLOW_OWNER),
        frame: {
          v: 1,
          id,
          kind: 'command',
          type: 'workflow.unwatch',
          ts: '',
          payload: { watchId },
        },
      }) as unknown as WsCommandContext;

    await unwatch.handle(frame('u1'));
    await unwatch.handle(frame('u2'));
    expect(h.countOf('c1')).toBe(0);
    expect(log.withOp('workflow.watch').map((line) => line['known'])).toEqual([true, false]);
  });
});
