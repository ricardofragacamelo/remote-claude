import { describe, expect, it, vi } from 'vitest';

import { WorkflowRunEvidence } from '@application/workflow';
import type {
  GitPort,
  RunItemRecord,
  RunSnapshots,
  StoredRun,
  WorkflowRunRepository,
} from '@application/workflow';
import { WorkflowEvidenceNotFoundError, WorkflowRunNotFoundError } from '@domain/workflow';

const OWNER = 'auth|owner';
const FOLDER = '/srv/app';

function anItem(index: number, commit: RunItemRecord['commit'] = null): RunItemRecord {
  return { loopSeq: 2, index, commit } as unknown as RunItemRecord;
}

function aStoredRun(overrides: Partial<StoredRun> = {}): StoredRun {
  return {
    id: 'run-1',
    git: {
      repository: true,
      origin: FOLDER,
      folder: FOLDER,
      branch: 'workflow/x',
      worktree: false,
    },
    items: [],
    ...overrides,
  } as unknown as StoredRun;
}

/** The use case over a run [run] the owner has, logs [logs], and a git that answers what it is asked. */
function evidenceOf(
  run: StoredRun | null,
  logs: Record<string, { text: string; truncated: boolean }> = {},
) {
  const runs = {
    read: vi.fn((_id: string, userId: string | null) =>
      Promise.resolve(userId === OWNER ? run : null),
    ),
  } as unknown as WorkflowRunRepository;
  const close = vi.fn(() => Promise.resolve());
  const snapshots: RunSnapshots = {
    open: (_id: string, userId: string) =>
      Promise.resolve(
        userId !== OWNER || run === null
          ? null
          : {
              run,
              version: { text: '', hash: '' },
              logs: Object.entries(logs).map(([name, log]) => ({
                name,
                size: log.text.length,
                truncated: log.truncated,
              })),
              // In two pieces, the second splitting a character, as a stream would hand it.
              async *log(name: string) {
                const bytes = new TextEncoder().encode(logs[name]?.text ?? '');
                yield bytes.subarray(0, 3);
                yield bytes.subarray(3);
              },
              close,
            },
      ),
    heads: () => Promise.resolve(new Map()),
  } as unknown as RunSnapshots;
  const git = {
    diff: vi.fn((_folder: string, from: string, to?: string) =>
      Promise.resolve({ text: `diff ${from}..${to ?? ''}`, truncated: false }),
    ),
    findCommit: vi.fn(() => Promise.resolve<string | null>(null)),
  };
  return {
    evidence: new WorkflowRunEvidence(runs, snapshots, git as unknown as GitPort),
    git,
    close,
  };
}

describe('the evidence of a run — plan 34, B-31, B-32', () => {
  it('reads a log whole, says whether it was cut, and closes the snapshot — S-194', async () => {
    const { evidence, close } = evidenceOf(aStoredRun(), {
      'check-0-1': { text: 'ação ✓ ok', truncated: true },
    });

    await expect(evidence.log('run-1', OWNER, 'check-0-1')).resolves.toEqual({
      name: 'check-0-1',
      text: 'ação ✓ ok',
      truncated: true,
      size: 'ação ✓ ok'.length,
    });
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('answers a log the run does not have, and somebody else’s run, as not found', async () => {
    const { evidence, close } = evidenceOf(aStoredRun());

    await expect(evidence.log('run-1', OWNER, 'nope')).rejects.toThrow(
      WorkflowEvidenceNotFoundError,
    );
    // The snapshot is closed even when the log is not there.
    expect(close).toHaveBeenCalledTimes(1);
    await expect(evidence.log('run-1', 'auth|other', 'nope')).rejects.toThrow(
      WorkflowRunNotFoundError,
    );
  });

  it('diffs the commit of a batch — the last visit that left one, never a reverted one — S-182', async () => {
    const run = aStoredRun({
      items: [
        anItem(0, { sha: 'aaa111', branch: 'b' }),
        anItem(1, { sha: 'bbb222', branch: 'b' }),
        anItem(1, { sha: 'ccc333', branch: 'b', reverted: true }),
      ],
    });
    const { evidence, git } = evidenceOf(run);

    await expect(evidence.diff('run-1', OWNER, 1)).resolves.toEqual({
      text: 'diff bbb222..',
      truncated: false,
      from: 'bbb222',
      to: null,
    });
    expect(git.diff).toHaveBeenCalledWith(FOLDER, 'bbb222');
    await expect(evidence.diff('run-1', OWNER, 7)).rejects.toMatchObject({
      params: { reason: 'noCommit' },
    });
  });

  it('diffs the whole branch from before its first commit — S-185', async () => {
    const run = aStoredRun({
      items: [anItem(0), anItem(1, { sha: 'bbb222', branch: 'b' }), anItem(2, { sha: 'c' })],
    });
    const { evidence } = evidenceOf(run);

    await expect(evidence.diff('run-1', OWNER, null)).resolves.toEqual({
      text: 'diff bbb222~1..workflow/x',
      truncated: false,
      from: 'bbb222~1',
      to: 'workflow/x',
    });
  });

  it('diffs the one commit of a run that commits at its end, found by its trailer — S-113', async () => {
    const { evidence, git } = evidenceOf(aStoredRun());
    git.findCommit.mockResolvedValueOnce('eee555');

    await expect(evidence.diff('run-1', OWNER, null)).resolves.toMatchObject({
      from: 'eee555',
      to: null,
    });
    expect(git.findCommit).toHaveBeenCalledWith(FOLDER, 'Workflow-Run: run-1');
    await expect(evidence.diff('run-1', OWNER, null)).rejects.toMatchObject({
      params: { reason: 'noCommit' },
    });
  });

  it('says there is no diff outside git, and not found for somebody else’s run', async () => {
    const outside = evidenceOf(
      aStoredRun({
        git: { repository: false, origin: FOLDER, folder: FOLDER, branch: null, worktree: false },
      }),
    );
    await expect(outside.evidence.diff('run-1', OWNER, null)).rejects.toMatchObject({
      params: { reason: 'noGit' },
    });
    await expect(
      evidenceOf(aStoredRun({ git: null })).evidence.diff('run-1', OWNER, 0),
    ).rejects.toMatchObject({ params: { reason: 'noGit' } });
    // A run of work whose branch is not known yet still finds its end commit.
    const branchless = evidenceOf(
      aStoredRun({
        git: { repository: true, origin: FOLDER, folder: FOLDER, branch: null, worktree: false },
        items: [anItem(0, { sha: 'aaa111' })],
      }),
    );
    branchless.git.findCommit.mockResolvedValueOnce('fff666');
    await expect(branchless.evidence.diff('run-1', OWNER, null)).resolves.toMatchObject({
      from: 'fff666',
    });
    await expect(outside.evidence.diff('run-1', 'auth|other', null)).rejects.toThrow(
      WorkflowRunNotFoundError,
    );
  });
});
