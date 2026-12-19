import { describe, expect, it, vi } from 'vitest';

import { watchWorkflows } from '@/features/workflow/services/workflow-watch.service';
import { FakeSubscriptionTransport } from '../../../../support/fake-subscription-transport';
import { aRemediation, aRunSummary, aStep } from '../../../../support/workflow-unit';

function aWatch() {
  const transport = new FakeSubscriptionTransport();
  const listener = {
    onRun: vi.fn(),
    onStep: vi.fn(),
    onRemediation: vi.fn(),
    onItem: vi.fn(),
    onDefinition: vi.fn(),
    onImported: vi.fn(),
    onStale: vi.fn(),
  };
  const stop = watchWorkflows(listener, transport);
  return { transport, listener, stop };
}

/** Acknowledges the last `workflow.watch` with a watch id. */
function acknowledge(transport: FakeSubscriptionTransport, watchId: string): void {
  const asked = transport.sentOf('workflow.watch').at(-1);
  transport.receive({
    kind: 'ack',
    type: 'workflow.watching',
    correlationId: asked?.id,
    payload: { watchId },
  });
}

/** A watch that is up, under [watchId] — the reading again its opening asked for already heard. */
function aWatching(watchId = 'w1') {
  const watch = aWatch();
  watch.transport.move('ready');
  acknowledge(watch.transport, watchId);
  watch.listener.onStale.mockClear();
  return watch;
}

const runUpdated = (seq: number, watchId = 'w1', id = 'r1') => ({
  type: 'workflow.runUpdated',
  seq,
  payload: { watchId, run: aRunSummary(id) },
});

describe('watching the runs — B-30, B-35', () => {
  it('watches once the socket is ready, and hands each event on in order — S-186', () => {
    const { transport, listener } = aWatch();
    expect(transport.sent).toEqual([]);

    transport.move('ready');
    expect(transport.sentOf('workflow.watch')).toHaveLength(1);
    acknowledge(transport, 'w1');
    transport.receive(runUpdated(1));
    transport.receive({
      type: 'workflow.stepUpdated',
      seq: 2,
      payload: { watchId: 'w1', runId: 'r1', step: aStep(1) },
    });
    transport.receive({
      type: 'workflow.remediationApplied',
      seq: 3,
      payload: { watchId: 'w1', runId: 'r1', remediation: aRemediation() },
    });
    transport.receive({
      type: 'workflow.definitionChanged',
      seq: 4,
      payload: {
        watchId: 'w1',
        workflowId: 'wf-1',
        change: 'activated',
        version: 2,
      },
    });

    expect(listener.onRun).toHaveBeenCalledWith(aRunSummary('r1'));
    expect(listener.onStep).toHaveBeenCalledWith('r1', aStep(1));
    expect(listener.onRemediation).toHaveBeenCalledWith('r1', aRemediation());
    expect(listener.onDefinition).toHaveBeenCalledTimes(1);
    expect(listener.onDefinition).toHaveBeenCalledWith(expect.anything());
    // Only the opening's own reading again: every frame came in order.
    expect(listener.onStale).toHaveBeenCalledTimes(1);
  });

  it('says what is open is stale once its first watch is acknowledged — what the screens read before it may have moved (plan 37, D-64)', () => {
    const { transport, listener } = aWatch();
    transport.move('ready');
    expect(listener.onStale).not.toHaveBeenCalled();

    acknowledge(transport, 'w1');

    expect(listener.onStale).toHaveBeenCalledTimes(1);
    expect(listener.onRun).not.toHaveBeenCalled();
  });

  it('hands on a batch added or moved — plan 34, B-09, S-181', () => {
    const { transport, listener } = aWatching();
    const item = {
      loop: 'each',
      loopSeq: 1,
      index: 0,
      label: 'a',
      labelOrigin: 'user',
      status: 'done',
      attempts: 0,
      visits: 1,
      startedAt: null,
      finishedAt: null,
      handoff: null,
      verification: null,
      commit: null,
    };

    transport.receive({
      type: 'workflow.itemUpdated',
      seq: 1,
      payload: { watchId: 'w1', runId: 'r1', item },
    });
    transport.receive(runUpdated(2));

    expect(listener.onItem).toHaveBeenCalledWith('r1', item);
    expect(listener.onStale).not.toHaveBeenCalled();
  });

  it('counts an error event in the seq without handing it on', () => {
    const { transport, listener } = aWatching();

    transport.receive({
      type: 'workflow.errorRaised',
      seq: 1,
      payload: { watchId: 'w1', runId: 'r1', seq: 1, error: {} },
    });
    transport.receive(runUpdated(2));

    expect(listener.onRun).toHaveBeenCalledTimes(1);
    expect(listener.onStale).not.toHaveBeenCalled();
  });

  it('ignores another watch, an unknown type, a frame without payload and a malformed one — S-187', () => {
    const { transport, listener } = aWatching();

    transport.receive(runUpdated(1, 'other'));
    transport.receive({
      type: 'audit.appended',
      seq: 1,
      payload: { watchId: 'w1' },
    });
    transport.receive({ type: 'workflow.runUpdated', seq: 1 });
    transport.receive({
      type: 'workflow.runUpdated',
      seq: 1,
      payload: { watchId: 'w1' },
    });

    expect(Object.values(listener).every((spy) => spy.mock.calls.length === 0)).toBe(true);
  });

  it('ignores the events before its acknowledgement, and an acknowledgement not its own', () => {
    const { transport, listener } = aWatch();
    transport.move('ready');

    transport.receive(runUpdated(1));
    transport.receive({
      kind: 'ack',
      type: 'workflow.watching',
      correlationId: 'nope',
      payload: { watchId: 'w9' },
    });
    transport.receive({
      kind: 'ack',
      type: 'workflow.watching',
      correlationId: transport.sentOf('workflow.watch')[0]?.id,
      payload: { nope: true },
    });
    transport.receive(runUpdated(1, 'w9'));

    expect(listener.onRun).not.toHaveBeenCalled();
    expect(listener.onStale).not.toHaveBeenCalled();
    acknowledge(transport, 'w1');
    transport.receive(runUpdated(1));
    expect(listener.onRun).toHaveBeenCalledTimes(1);
    expect(listener.onStale).toHaveBeenCalledTimes(1);
  });

  it('says what is open is stale on a hole in the seq, and goes on from there — S-186', () => {
    const { transport, listener } = aWatching();

    transport.receive(runUpdated(2));
    expect(listener.onStale).toHaveBeenCalledTimes(1);
    expect(listener.onRun).not.toHaveBeenCalled();

    transport.receive(runUpdated(3));
    expect(listener.onRun).toHaveBeenCalledTimes(1);

    transport.receive({ ...runUpdated(0), seq: undefined });
    expect(listener.onStale).toHaveBeenCalledTimes(2);
  });

  it('a frame repeated is a hole too — the cache is read again, never applied twice', () => {
    const { transport, listener } = aWatching();

    transport.receive(runUpdated(1));
    transport.receive(runUpdated(1));

    expect(listener.onRun).toHaveBeenCalledTimes(1);
    expect(listener.onStale).toHaveBeenCalledTimes(1);
  });

  it('watches again after a reconnect, says what is open is stale, and starts the seq over — S-186', () => {
    const { transport, listener } = aWatching();
    transport.receive(runUpdated(1));

    transport.move('reconnecting');
    transport.receive(runUpdated(2));
    expect(listener.onRun).toHaveBeenCalledTimes(1);

    transport.move('ready');
    expect(transport.sentOf('workflow.watch')).toHaveLength(2);
    expect(listener.onStale).not.toHaveBeenCalled();
    acknowledge(transport, 'w2');
    expect(listener.onStale).toHaveBeenCalledTimes(1);

    transport.receive(runUpdated(1, 'w1'));
    transport.receive(runUpdated(1, 'w2'));
    expect(listener.onRun).toHaveBeenCalledTimes(2);
    expect(listener.onStale).toHaveBeenCalledTimes(1);
  });

  it('asks once however many times the socket says ready — idempotent', () => {
    const { transport } = aWatch();

    transport.move('ready');
    transport.move('ready');
    acknowledge(transport, 'w1');
    transport.move('ready');

    expect(transport.sentOf('workflow.watch')).toHaveLength(1);
  });

  it('unwatches when stopped, hears nothing after, and says nothing when it never watched', () => {
    const watched = aWatching();
    watched.stop();
    expect(watched.transport.sent.at(-1)).toMatchObject({
      type: 'workflow.unwatch',
      payload: { watchId: 'w1' },
    });
    expect(watched.transport.listeners.size).toBe(0);
    expect(watched.transport.watchers.size).toBe(0);

    const never = aWatch();
    never.stop();
    expect(never.transport.sent).toEqual([]);
  });
});
