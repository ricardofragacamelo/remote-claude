import { describe, expect, it } from 'vitest';
import { EventEmitter2 } from '@nestjs/event-emitter';

import {
  BusWorkflowNotices,
  LoggingAdmissionObserver,
  RECENT_DISCARDS,
  WORKFLOW_RUN_ADMITTED,
  WORKFLOW_WATCH_LOST,
} from '@adapter/outbound/workflow/workflow-observers';
import { WorkflowTriggerListeners } from '@adapter/outbound/workflow/workflow-trigger.listeners';
import { SessionRegistry } from '@application/session';
import type { TriggerFact, WorkflowTriggers } from '@application/workflow';
import {
  aConversation,
  aSession,
  RecordingHandle,
} from '../../../../support/builders/session.builder';
import { FixedClock } from '../../../../support/fakes/fixed-clock';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';

const AT = new Date('2026-12-07T10:00:00.000Z');

function listeners(onFact: (fact: TriggerFact) => Promise<unknown[]>) {
  const registry = new SessionRegistry(10, new FixedClock(AT));
  const session = aSession();
  registry.add({ session, handle: new RecordingHandle(), conversation: aConversation() });
  const log = new RecordingLogger();
  const heard = new WorkflowTriggerListeners(
    { onFact } as unknown as WorkflowTriggers,
    registry,
    log.logger,
  );
  return { heard, log, session };
}

describe('the facts of the bus, heard by the triggers — plan 32, B-17', () => {
  it('hands a fact of a session over as a trigger reads it', async () => {
    const facts: TriggerFact[] = [];
    const { heard, session } = listeners((fact) => {
      facts.push(fact);
      return Promise.resolve([]);
    });
    await heard.onSessionFact({
      name: 'session.closed',
      eventId: 'e1',
      at: AT,
      reason: 'completed',
      session: {
        id: session.id.value,
        userId: 'auth|owner',
        workspace: '/w',
        engine: 'claude',
        conversation: null,
        origin: 'human',
        workflowRunId: null,
        item: null,
        depth: 0,
      },
    });

    expect(facts).toMatchObject([
      { on: 'session.closed', eventId: 'e1', userId: 'auth|owner', data: { reason: 'completed' } },
    ]);
  });

  it('hands a request of permission over as permission.requested, of a live session only — S-80', async () => {
    const facts: TriggerFact[] = [];
    const { heard, session } = listeners((fact) => {
      facts.push(fact);
      return Promise.resolve([]);
    });
    await heard.onPermissionRequested({
      request: { id: 'r1', sessionId: session.id, interaction: null, riskHint: 'write' },
    } as never);
    await heard.onPermissionRequested({
      request: {
        id: 'r2',
        sessionId: aSession({ id: '01J0ABCDEFGHJKMNPQRSTVWXY0' }).id,
        interaction: null,
      },
    } as never);
    await heard.onPermissionRequested({
      request: { id: 'r3', sessionId: session.id, interaction: { kind: 'question' } },
    } as never);

    expect(facts).toMatchObject([
      {
        on: 'permission.requested',
        eventId: 'permission:r1',
        data: { requestId: 'r1', kind: null, riskHint: 'write' },
      },
      {
        on: 'permission.requested',
        eventId: 'permission:r3',
        data: { kind: 'question', riskHint: null },
      },
    ]);
  });

  it('keeps a failure of the triggers to itself, logged', async () => {
    const { heard, log, session } = listeners(() => Promise.reject(new Error('on fire')));
    await expect(
      heard.onPermissionRequested({
        request: { id: 'r1', sessionId: session.id, interaction: null },
      } as never),
    ).resolves.toBeUndefined();

    expect(log.withOp('workflow.trigger').some((entry) => entry.level === 'error')).toBe(true);
  });
});

describe('what is said of a trigger refused and of a folder lost — plan 32, B-18, B-48', () => {
  it('counts the runs refused by reason, logging each, and keeps the newest for the diagnostic', () => {
    const log = new RecordingLogger();
    const observer = new LoggingAdmissionObserver(log.logger, new EventEmitter2());
    observer.discarded('w1', 'e1', 'rate');
    observer.discarded('w1', 'e2', 'rate');
    observer.discarded('w2', 'e3', 'depth');

    expect(observer.discards()).toEqual({ rate: 2, depth: 1 });
    expect(log.withOp('workflow.admission')).toHaveLength(3);
    expect(observer.recentDiscards().map((discard) => discard.reason)).toEqual([
      'depth',
      'rate',
      'rate',
    ]);
    for (let index = 0; index < RECENT_DISCARDS; index += 1) {
      observer.discarded('w3', `x${String(index)}`, 'concurrency');
    }
    expect(observer.recentDiscards()).toHaveLength(RECENT_DISCARDS);
    expect(observer.recentDiscards()[0]?.workflowId).toBe('w3');
  });

  it('puts a run admitted on the bus, for the executor — B-19', () => {
    const emitter = new EventEmitter2();
    const heard: unknown[] = [];
    emitter.on(WORKFLOW_RUN_ADMITTED, (runId) => heard.push(runId));
    const log = new RecordingLogger();
    new LoggingAdmissionObserver(log.logger, emitter).admitted('w1', 'r1');

    expect(heard).toEqual(['r1']);
    expect(log.withOp('workflow.admission')[0]).toMatchObject({ runId: 'r1' });
  });

  it('puts a lost folder on the bus, logged at warn, and survives a listener that fails', () => {
    const emitter = new EventEmitter2();
    const heard: unknown[] = [];
    emitter.on(WORKFLOW_WATCH_LOST, (event) => heard.push(event));
    const log = new RecordingLogger();
    new BusWorkflowNotices(emitter, log.logger).watchLost('auth|owner', 'w1', '/srv/app');

    expect(heard).toEqual([{ userId: 'auth|owner', workflowId: 'w1', folder: '/srv/app' }]);
    expect(log.withOp('workflow.watchLost')[0]?.level).toBe('warn');

    emitter.on(WORKFLOW_WATCH_LOST, () => {
      throw new Error('boom');
    });
    expect(() =>
      new BusWorkflowNotices(emitter, log.logger).watchLost('u', 'w', '/x'),
    ).not.toThrow();
  });
});
