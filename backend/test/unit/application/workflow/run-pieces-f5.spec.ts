import { describe, expect, it } from 'vitest';

import {
  holdOf,
  toRunError,
  toRunItem,
  toRunRecord,
  toRunStep,
  WorkflowRunReads,
  withHold,
} from '@application/workflow';
import type { DefinitionChange, StoredRun } from '@application/workflow';
import { WorkflowRunNotFoundError } from '@domain/workflow';
import { YamlRunCodec } from '@adapter/outbound/workflow/yaml-run.codec';
import { WORKFLOW_NOW, WORKFLOW_OWNER, aStep } from '../../../support/builders/workflow.builder';
import { settle } from '../../../support/workflow/engine-harness';
import { actionsHarness, FakeDesk, steps } from '../../../support/workflow/actions-harness';

describe('a control waiting for the safe point, in the position — plan 32, B-29', () => {
  it('reads a hold only when it is one', () => {
    expect(holdOf({ position: null })).toBeNull();
    expect(holdOf({ position: { hold: 'pause' } })).toBeNull();
    expect(holdOf({ position: { hold: { kind: 'skip', by: 'person' } } })).toBeNull();
    expect(holdOf({ position: { hold: { kind: 'stop', by: 'robot' } } })).toBeNull();
    expect(holdOf({ position: { hold: { kind: 'stop', by: 'switch' } } })).toEqual({
      kind: 'stop',
      by: 'switch',
    });
  });

  it('puts one in, and takes it out, of a position', () => {
    expect(withHold(null, { kind: 'pause', by: 'person' })).toBeNull();
    expect(withHold({ step: 'a', hold: { kind: 'pause', by: 'person' } }, null)).toEqual({
      step: 'a',
    });
    expect(withHold({ step: 'a' }, { kind: 'stop', by: 'person' })).toEqual({
      step: 'a',
      hold: { kind: 'stop', by: 'person' },
    });
  });
});

describe('the waits that look again by themselves, after a restart — plan 32, B-28', () => {
  it('looks at a condition and for a slot at once, and a time at its end', async () => {
    const h = actionsHarness();
    h.sessions.capacity = 0;
    const slot = await h.run(
      steps(
        '  work:\n    action: session.start\n    workspace: /w\n    prompt: p\n    permissions: ask-human\n    waitFor: none\n',
      ),
    );
    const condition = await h.run(
      steps(
        '  look:\n    action: wait\n    until: { inputs.go: { equals: true } }\n    timeout: 1h\n',
      ),
    );
    h.sessions.capacity = 1;

    await h.recovery.recover();
    await h.scheduler.advance(0);
    await settle();

    expect((await h.read(slot)).status).toBe('succeeded');
    expect((await h.read(condition)).status).toBe('waiting');
  });
});

describe('what a screen reads of the runs — plan 32, B-30', () => {
  it('reads one whole with its hash and decisions, a page, and refuses another’s', async () => {
    const h = actionsHarness();
    const runId = await h.run(
      steps('  ask:\n    action: decision.request\n    title: T\n    questions: [{ prompt: Q }]\n'),
    );
    const reads = new WorkflowRunReads(h.runs, h.workflows, h.desk, new YamlRunCodec(), h.clock);
    const record = await reads.one(runId, WORKFLOW_OWNER);

    expect(record.hash).toMatch(/^sha256:/);
    expect(record.decisions.map((fact) => fact.title)).toEqual(['T']);
    expect(
      (await reads.page({ userId: WORKFLOW_OWNER, cursor: null, limit: 5 })).items,
    ).toHaveLength(1);
    await expect(reads.one(runId, 'auth|other')).rejects.toBeInstanceOf(WorkflowRunNotFoundError);

    const unknownVersion = new WorkflowRunReads(
      h.runs,
      { versionById: () => Promise.resolve(null) } as never,
      new FakeDesk(),
      new YamlRunCodec(),
      h.clock,
    );
    expect((await unknownVersion.one(runId, WORKFLOW_OWNER)).hash).toBe('');
  });
});

describe('the record of a run, as run@1 — plan 32, B-30', () => {
  it('writes each entry with its duration and its error, and a run with what it opened', () => {
    expect(toRunError(null)).toBeNull();
    expect(toRunError({ kind: 'x' })).toBeNull();
    expect(toRunStep(aStep(1)).durationMs).toBeNull();
    expect(
      toRunStep(aStep(2, { finishedAt: new Date(WORKFLOW_NOW.getTime() + 1_500) })).durationMs,
    ).toBe(1_500);
    expect(
      toRunError({
        kind: 'timeout',
        messageKey: 'k',
        params: {},
        details: null,
        log: null,
        diagnosis: { probableCause: 'slow' },
        remediations: ['stop'],
        open: false,
      }),
    ).toMatchObject({ diagnosis: { probableCause: 'slow' } });

    const run = {
      id: 'run-1',
      userId: WORKFLOW_OWNER,
      workflowId: null,
      versionId: 'v',
      version: 2,
      workflowName: 'W',
      trigger: { on: 'manual' },
      inputs: { a: 1 },
      depth: 1,
      parentRunId: 'parent',
      limits: { maxDepth: 3 },
      costUnit: 'usd',
      locale: null,
      createdAt: WORKFLOW_NOW,
      origin: 'native',
      status: 'running',
      position: null,
      costAmount: '0',
      sessions: 0,
      summary: null,
      startedAt: null,
      finishedAt: null,
      rowVersion: 1,
      steps: [aStep(1, { error: { open: true } })],
      items: [],
      remediations: [],
      decisions: [
        { decisionId: 'd-1', stepSeq: 1, step: 'ask', itemIndex: null },
        { decisionId: 'd-gone', stepSeq: 1, step: 'ask', itemIndex: null },
      ],
      wait: null,
    } as unknown as StoredRun;
    const record = toRunRecord(
      {
        run,
        hash: 'sha256:x',
        decisions: [
          {
            id: 'd-1',
            title: 'T',
            status: 'answered',
            answers: [{ questionId: 'q1' }],
            by: 'user',
            from: 'web',
            at: WORKFLOW_NOW,
          },
        ],
      },
      WORKFLOW_NOW,
    );

    expect(record).toMatchObject({
      workflow: { id: null, name: 'W', version: 2, hash: 'sha256:x' },
      trigger: { on: 'manual', by: null, from: null, eventId: null, data: {} },
      parentRunId: 'parent',
      counts: { steps: 1, decisions: 1, remediations: 0, errors: 1 },
      decisions: [{ id: 'd-1', seq: 1, at: WORKFLOW_NOW.toISOString() }],
    });
    expect(record.trigger.at).toBe(WORKFLOW_NOW.toISOString());

    const bare = toRunRecord(
      {
        run: {
          ...run,
          trigger: {},
          steps: [aStep(1, { startedAt: null })],
        } as unknown as StoredRun,
        hash: '',
        decisions: [
          { id: 'd-1', title: 'T', status: 'open', answers: null, by: null, from: null, at: null },
        ],
      },
      WORKFLOW_NOW,
    );
    expect(bare.trigger.on).toBe('');
    expect(bare.steps[0]?.startedAt).toBeNull();
    expect(bare.decisions[0]).toMatchObject({ answers: null, at: null });
  });
});

describe('the batches in the record — plan 34, B-03', () => {
  it('carries the batches and the note of a step, and leaves them out of a run without — S-05, S-06', () => {
    const handoff = {
      status: 'done',
      summary: 's',
      filesChanged: [],
      decisionsTaken: [],
      remaining: [],
      openIssues: [],
      needsDecision: [],
    };
    const batch = {
      loop: 'each',
      loopSeq: 1,
      index: 0,
      label: 'a',
      labelOrigin: 'user',
      value: 'a',
      status: 'done',
      attempts: 1,
      visits: 2,
      startedAt: WORKFLOW_NOW,
      finishedAt: WORKFLOW_NOW,
      handoff,
      verification: { passed: true, exitCode: 0, summary: 'ok' },
      commit: { sha: 'abc', branch: 'workflow/x' },
    };
    const run = {
      id: 'r1',
      workflowId: 'w',
      workflowName: 'W',
      version: 1,
      trigger: { on: 'manual' },
      inputs: {},
      status: 'running',
      position: { step: 'work', seq: 2, item: 0, attempt: 1, since: WORKFLOW_NOW.toISOString() },
      depth: 0,
      parentRunId: null,
      limits: {},
      costAmount: '0',
      costUnit: 'usd',
      sessions: 1,
      summary: null,
      createdAt: WORKFLOW_NOW,
      startedAt: WORKFLOW_NOW,
      finishedAt: null,
      origin: 'native',
      steps: [aStep(2, { output: { handoff } }), aStep(3, { output: { handoff: 'x' } })],
      items: [
        batch,
        { ...batch, index: 1, handoff: null, verification: null, commit: null, finishedAt: null },
      ],
      remediations: [],
      decisions: [],
      wait: null,
    } as unknown as StoredRun;

    const record = toRunRecord({ run, hash: 'h', decisions: [] }, WORKFLOW_NOW);

    expect(record.position?.item).toBe(0);
    expect(record.steps[0]?.handoff).toEqual(handoff);
    expect(record.steps[1]).not.toHaveProperty('handoff');
    expect(record.items).toEqual([
      expect.objectContaining({
        index: 0,
        labelOrigin: 'user',
        handoff,
        verification: { passed: true, exitCode: 0, summary: 'ok' },
        commit: { sha: 'abc', branch: 'workflow/x' },
        finishedAt: WORKFLOW_NOW.toISOString(),
      }),
      expect.objectContaining({
        index: 1,
        handoff: null,
        verification: null,
        commit: null,
        finishedAt: null,
      }),
    ]);
    expect(toRunItem(batch as never).startedAt).toBe(WORKFLOW_NOW.toISOString());
    expect(
      toRunRecord(
        { run: { ...run, items: [], position: null } as StoredRun, hash: 'h', decisions: [] },
        WORKFLOW_NOW,
      ),
    ).not.toHaveProperty('items');
    expect(
      toRunRecord(
        {
          run: { ...run, position: { step: 'work', seq: 2 } } as unknown as StoredRun,
          hash: 'h',
          decisions: [],
        },
        WORKFLOW_NOW,
      ).position?.item,
    ).toBeNull();
  });
});

describe('a change of a workflow, said — plan 32, B-30', () => {
  it('says each save, activation, deactivation, deletion and the switch', async () => {
    const h = actionsHarness();
    const said: [string | null, DefinitionChange, number | null][] = [];
    const definitions = new (
      h.definitions.constructor as new (...args: unknown[]) => typeof h.definitions
    )(
      h.workflows,
      (h.definitions as unknown as { validator: unknown }).validator,
      h.ids,
      h.clock,
      null,
      null,
      null,
      null,
      {
        changed: (
          _user: string,
          id: string | null,
          change: DefinitionChange,
          version: number | null,
        ) => said.push([id, change, version]),
      },
    );
    const text = steps('  tell: { action: notify, message: m }\n');
    const created = await definitions.create(WORKFLOW_OWNER, text);
    await definitions.save(created.id, WORKFLOW_OWNER, text, 1);
    await definitions.save(created.id, WORKFLOW_OWNER, `${text}# outro\n`, 1);
    await definitions.activate(created.id, WORKFLOW_OWNER, 1, created.latest.contentHash);
    await definitions.deactivate(created.id, WORKFLOW_OWNER);
    await definitions.deactivate(created.id, WORKFLOW_OWNER);
    await definitions.setPaused(WORKFLOW_OWNER, true);
    await definitions.setPaused(WORKFLOW_OWNER, false);
    await definitions.remove(created.id, WORKFLOW_OWNER);

    expect(said).toEqual([
      [created.id, 'saved', 1],
      [created.id, 'saved', 2],
      [created.id, 'activated', 1],
      [created.id, 'deactivated', 1],
      [null, 'paused', null],
      [null, 'resumed', null],
      [created.id, 'deleted', null],
    ]);
  });
});
