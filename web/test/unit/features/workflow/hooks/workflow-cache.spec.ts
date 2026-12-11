import { describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryObserver } from '@tanstack/react-query';
import type { WorkflowRun, WorkflowRunPagePayload } from '@remote-claude/contracts';

import {
  applyItem,
  applyRemediation,
  applyRun,
  applyStep,
  reloadAll,
} from '@/features/workflow/hooks/workflow-cache';
import { workflowKeys } from '@/features/workflow/lib/workflow-keys';
import {
  aRemediation,
  aRun,
  aRunPage,
  aRunSummary,
  aStep,
} from '../../../../support/workflow-unit';

const ALL = workflowKeys.runList({});
const RUNNING = workflowKeys.runList({ status: 'running' });

function aCache(): QueryClient {
  const client = new QueryClient();
  client.setQueryData(ALL, aRunPage(aRunSummary('r1'), aRunSummary('r2')));
  client.setQueryData(RUNNING, aRunPage(aRunSummary('r2')));
  client.setQueryData(workflowKeys.run('r1'), aRun('r1', { steps: [aStep(1)] }));
  return client;
}

const idsOf = (client: QueryClient, key: readonly unknown[]) =>
  client.getQueryData<WorkflowRunPagePayload>(key)?.items.map((run) => run.id);

const openRun = (client: QueryClient, id = 'r1') =>
  client.getQueryData<WorkflowRun>(workflowKeys.run(id));

describe('a run, as the watch says it now — S-198, S-186', () => {
  it('replaces a known run in every list in place, and puts a new one on top', () => {
    const client = aCache();
    applyRun(client, aRunSummary('r2', { status: 'paused' }));
    applyRun(client, aRunSummary('r3'));

    expect(idsOf(client, ALL)).toEqual(['r3', 'r1', 'r2']);
    expect(idsOf(client, RUNNING)).toEqual(['r3', 'r2']);
    expect(
      client.getQueryData<WorkflowRunPagePayload>(ALL)?.items.find((run) => run.id === 'r2')
        ?.status,
    ).toBe('paused');
  });

  it('applies the head to the open run and keeps its timeline', () => {
    const client = aCache();
    const position = { step: 'b', seq: 2, item: null, attempt: 1, since: 'now' };
    applyRun(
      client,
      aRunSummary('r1', {
        status: 'succeeded',
        position,
        finishedAt: 'later',
        durationMs: 9,
        cost: { amount: '1', unit: 'usd', budget: '5' },
        sessions: 3,
      }),
    );

    expect(openRun(client)).toMatchObject({
      status: 'succeeded',
      position,
      finishedAt: 'later',
      durationMs: 9,
      cost: { amount: '1', unit: 'usd', budget: '5' },
      sessions: 3,
      steps: [aStep(1)],
    });
  });

  it('applying the same run twice changes nothing more — idempotent', () => {
    const client = aCache();
    applyRun(client, aRunSummary('r3'));
    applyRun(client, aRunSummary('r3'));

    expect(idsOf(client, ALL)).toEqual(['r3', 'r1', 'r2']);
  });

  it('leaves a list and a run nobody read unread', () => {
    const client = new QueryClient();
    // A list asked for and not answered yet: in the cache, with no data.
    client.getQueryCache().build(client, { queryKey: workflowKeys.runList({ workflowId: 'x' }) });
    applyRun(client, aRunSummary('r1'));

    expect(client.getQueryData(workflowKeys.runList({ workflowId: 'x' }))).toBeUndefined();
    expect(openRun(client)).toBeUndefined();
  });
});

describe('a batch of the open run, in its place — plan 34, S-181', () => {
  const batch = (index: number, status: string, loopSeq = 1) =>
    ({ loop: 'each', loopSeq, index, label: null, status }) as never;

  it('replaces a known batch, and adds a new one in the order of its loop', () => {
    const client = aCache();
    applyItem(client, 'r1', batch(1, 'pending'));
    applyItem(client, 'r1', batch(0, 'running'));
    applyItem(client, 'r1', batch(0, 'done', 3));
    applyItem(client, 'r1', batch(1, 'done'));

    expect(openRun(client)?.items?.map((item) => [item.loopSeq, item.index, item.status])).toEqual([
      [1, 0, 'running'],
      [1, 1, 'done'],
      [3, 0, 'done'],
    ]);
  });

  it('leaves a run nobody read unread', () => {
    const client = aCache();
    applyItem(client, 'r9', batch(0, 'done'));

    expect(openRun(client, 'r9')).toBeUndefined();
  });
});

describe('a step of the open run, in its place — S-186, S-187', () => {
  it('adds a new step in order and replaces a known one', () => {
    const client = aCache();
    applyStep(client, 'r1', aStep(2));
    applyStep(client, 'r1', aStep(1, { status: 'succeeded' }));

    expect(openRun(client)?.steps).toEqual([aStep(1, { status: 'succeeded' }), aStep(2)]);
  });

  it('a step of another run does not change the open one — S-187', () => {
    const client = aCache();
    const before = openRun(client);
    applyStep(client, 'r2', aStep(2));

    expect(openRun(client)).toBe(before);
    expect(openRun(client, 'r2')).toBeUndefined();
  });
});

describe('a remediation applied, on another screen too — S-204', () => {
  it('adds it once, however many times it is told', () => {
    const client = aCache();
    applyRemediation(client, 'r1', aRemediation());
    applyRemediation(client, 'r1', aRemediation());
    applyRemediation(client, 'r1', aRemediation({ action: 'resume' }));
    applyRemediation(client, 'r1', aRemediation({ at: '2026-12-01T11:00:00.000Z' }));

    expect(openRun(client)?.remediations.map((entry) => entry.action)).toEqual([
      'pause',
      'resume',
      'pause',
    ]);
  });

  it('leaves a run nobody opened unopened', () => {
    const client = aCache();
    applyRemediation(client, 'r9', aRemediation());

    expect(openRun(client, 'r9')).toBeUndefined();
  });
});

describe('everything read again — S-186', () => {
  it('invalidates every workflow key, and nothing else', async () => {
    const client = aCache();
    client.setQueryData(['decisions', 'open'], { items: [] });
    reloadAll(client);
    await Promise.resolve();

    expect(client.getQueryState(ALL)?.isInvalidated).toBe(true);
    expect(client.getQueryState(workflowKeys.run('r1'))?.isInvalidated).toBe(true);
    expect(client.getQueryState(['decisions', 'open'])?.isInvalidated).toBe(false);
  });
});

describe('a read of the run still on its way when the watch says more — B-45', () => {
  /** The open run with a read of it on its way: each read waits for the test to answer it. */
  async function reading() {
    const client = aCache();
    const answers: ((run: WorkflowRun) => void)[] = [];
    const observer = new QueryObserver(client, {
      queryKey: workflowKeys.run('r1'),
      queryFn: () => new Promise<WorkflowRun>((resolve) => answers.push(resolve)),
    });
    const stop = observer.subscribe(() => undefined);
    await vi.waitFor(() => {
      expect(answers).toHaveLength(1);
    });
    return { client, answers, stop };
  }

  it.each([
    ['a run', (client: QueryClient) => applyRun(client, aRunSummary('r1', { status: 'waiting' }))],
    ['a step', (client: QueryClient) => applyStep(client, 'r1', aStep(2, { status: 'waiting' }))],
  ])(
    'reads it again after %s announced, so the read begun before never lands over it',
    async (_, announce) => {
      const { client, answers, stop } = await reading();
      announce(client);
      await vi.waitFor(() => {
        expect(answers).toHaveLength(2);
      });

      const after = aRun('r1', {
        status: 'waiting',
        steps: [aStep(1), aStep(2, { status: 'waiting' })],
      });
      answers[1]?.(after);
      answers[0]?.(aRun('r1', { status: 'running', steps: [aStep(1)] }));
      await vi.waitFor(() => {
        expect(openRun(client)).toEqual(after);
      });
      stop();
    },
  );

  it('reads nothing again when no read is on its way', () => {
    const client = aCache();
    applyRun(client, aRunSummary('r1', { status: 'waiting' }));
    applyStep(client, 'r1', aStep(2));

    expect(client.getQueryState(workflowKeys.run('r1'))?.isInvalidated).toBe(false);
  });
});
