import { describe, expect, it } from 'vitest';

import { BuilderFailures } from '@application/workflow';
import type { RunStepRecord, StoredRun } from '@application/workflow';

const error = (open: boolean, details = 'boom') => ({
  kind: 'sessionFailed',
  messageKey: 'workflow.runError.sessionFailed',
  params: {},
  details,
  log: null,
  diagnosis: null,
  remediations: ['stop'],
  open,
});

function step(seq: number, overrides: Partial<RunStepRecord> = {}): RunStepRecord {
  return {
    seq,
    step: `s${String(seq)}`,
    action: 'session.start',
    item: null,
    visit: 1,
    attempt: 1,
    status: 'succeeded',
    startedAt: null,
    finishedAt: null,
    cost: null,
    session: null,
    prompt: null,
    output: null,
    error: null,
    guidance: null,
    waitingFor: null,
    ...overrides,
  };
}

const session = (workspace: string | null) => ({
  id: 'x',
  conversation: null,
  title: null,
  workspace,
});

function failures(run: Partial<StoredRun> | null, source: string | null = 'name: Ran') {
  return new BuilderFailures(
    {
      read: (runId, userId) =>
        Promise.resolve(
          run === null || userId !== 'owner'
            ? null
            : ({
                id: runId,
                workflowId: 'W1',
                versionId: 'v4',
                version: 4,
                origin: 'native',
                status: 'failed',
                steps: [],
                ...run,
              } as StoredRun),
        ),
    },
    {
      versionById: () => Promise.resolve(source === null ? null : ({ source } as never)),
    },
  );
}

describe('the failure a diagnosis opens on — plan 41, B-06', () => {
  it('says the version, the path and the last error still open — S-28', async () => {
    const steps = [
      step(1, { error: error(false, 'old'), session: session('/srv/a') }),
      step(2, {
        error: error(true, 'the one'),
        status: 'failed',
        visit: 2,
        item: { index: 3, value: 'x' },
        session: session('/srv/b'),
      }),
      step(3, { error: error(false, 'later'), session: session('/srv/c') }),
    ];
    const failure = await failures({ steps }).read('r1', 'owner');

    expect(failure).toMatchObject({
      runId: 'r1',
      workflowId: 'W1',
      version: 4,
      source: 'name: Ran',
      step: 's2',
      error: { details: 'the one' },
      workspace: '/srv/b',
    });
    expect(failure.path[1]).toEqual({
      step: 's2',
      action: 'session.start',
      status: 'failed',
      visit: 2,
      batch: 3,
    });
  });

  it('takes the last error when none is open, and the last folder the run used — S-99', async () => {
    const steps = [step(1, { session: session('/srv/a') }), step(2, { error: error(false) })];
    const failure = await failures({ status: 'stopped', steps }).read('r1', 'owner');
    expect(failure).toMatchObject({ step: 's2', workspace: '/srv/a' });
  });

  it('takes the folder of git when no session opened, or none at all — S-100', async () => {
    const git = {
      repository: true,
      origin: '/srv/a',
      folder: '/srv/g',
      branch: null,
      worktree: false,
    };
    expect((await failures({ git }).read('r1', 'owner')).workspace).toBe('/srv/g');
    expect(await failures({}, null).read('r1', 'owner')).toMatchObject({
      workspace: null,
      step: null,
      error: null,
      source: '',
    });
  });

  it.each([
    ['succeeded', [step(1)]],
    ['running', [step(1, { error: error(false) })]],
    ['waiting', [step(1, { error: error(true) })]],
    ['stopped', [step(1)]],
  ] as const)('refuses a run %s with nothing to explain — S-30', async (status, steps) => {
    await expect(failures({ status, steps }).read('r1', 'owner')).rejects.toMatchObject({
      code: 'WORKFLOW_BUILDER_RUN_NOT_FAILED',
    });
  });

  it('refuses another person’s run as one that is not there, and an imported one — S-31, S-32', async () => {
    await expect(failures({}).read('r1', 'other')).rejects.toMatchObject({
      code: 'WORKFLOW_RUN_NOT_FOUND',
    });
    await expect(failures({ origin: 'imported' }).read('r1', 'owner')).rejects.toMatchObject({
      code: 'WORKFLOW_RUN_IMPORTED',
    });
  });
});
