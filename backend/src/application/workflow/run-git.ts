import path from 'node:path';

import type { Clock } from '@domain/shared';
import {
  commitTrailers,
  defaultBranchOf,
  interpolate,
  workFolderOf,
  WorkflowItemStateConflictError,
} from '@domain/workflow';
import type { WorkflowDefinition } from '@domain/workflow';
import type { GitPort } from './ports/git.port';
import type { WorkflowTrail } from './ports/run-engine.port';
import type { RunGitState, RunItemRecord, StoredRun } from './ports/workflow-run.repository';
import { itemText } from './run-items';

/**
 * Where the worktrees of the runs of a folder live: inside it, so its `project` rules — the ones the
 * person granted, and the one the preflight grants for the run — reach the sessions and the
 * verification working there, relative patterns included (plan 34, D-89). The adapter keeps the
 * folder out of the folder's own `git status`.
 */
export const RUN_WORKTREES = path.join('.remote-claude', 'worktrees');

/** What the preflight chose for git (plan 34, B-21): reuse the branch, or a worktree after all. */
export interface GitChoices {
  readonly branch?: 'reuse' | 'suffix';
  readonly worktree?: boolean;
}

/** The commit a batch left, as the run keeps it (the `WorkflowCommit` of the contract). */
export interface RunCommit {
  readonly sha: string;
  readonly branch: string;
  readonly message: string;
  readonly reverted?: boolean;
}

/** The choices the preflight left in its output, when the run has one (`output.git`). */
function choicesOf(run: StoredRun): GitChoices {
  const preflight = [...run.steps].reverse().find((entry) => entry.action === 'preflight');
  const git = preflight?.output?.['git'];
  return typeof git === 'object' && git !== null ? (git as GitChoices) : {};
}

/**
 * What a run of work does with git (plan 34, B-20; proposal §9.8): before its first step of work, a
 * branch of its own — or a worktree, the person's checkout untouched (S-118); a commit per batch that
 * passed its verification (`perItem`), or one at the end (`atEnd`), or none (`never`); never an
 * empty commit (S-114), never twice the same one after a restart (S-115), never a push (D-18). Every
 * commit goes to the trail (S-120).
 */
export class RunGit {
  constructor(
    private readonly git: GitPort,
    private readonly trail: WorkflowTrail | null,
    private readonly clock: Clock,
  ) {}

  /** The git of [run], set up: where it works and on which branch. */
  async prepare(run: StoredRun, definition: WorkflowDefinition): Promise<RunGitState> {
    const policy = definition.git;
    const origin = run.workFolder ?? workFolderOf(definition, { inputs: run.inputs });
    const none = { repository: false, origin: origin ?? '', folder: origin ?? '', branch: null };
    if (policy === null || origin === null) {
      return { ...none, worktree: false };
    }
    const status = await this.git.status(origin);
    if (!status.repository) {
      // Not a repository: the run works, and commits nothing (S-109).
      return { ...none, worktree: false };
    }
    const choices = choicesOf(run);
    const wanted = branchNameOf(run, definition);
    if (policy.worktree || choices.worktree === true) {
      const folder = path.join(origin, RUN_WORKTREES, shortOf(run.id));
      await this.git.addWorktree(origin, folder, wanted, run.userId);
      return { repository: true, origin, folder, branch: wanted, worktree: true };
    }
    const branch = await this.checkedOut(origin, wanted, choices);
    return { repository: true, origin, folder: origin, branch, worktree: false };
  }

  /**
   * The commit of a batch that passed (`perItem`, S-112): its label in the message, the trailers
   * that find it again after a restart (S-115). `null` with nothing to commit (S-114), or when the
   * run commits otherwise.
   */
  async commitItem(
    run: StoredRun,
    definition: WorkflowDefinition,
    item: RunItemRecord,
  ): Promise<RunCommit | null> {
    if (definition.git?.commit !== 'perItem') {
      return null;
    }
    const key = `${String(item.loopSeq)}.${String(item.index)}.${String(item.visits)}`;
    return this.commit(run, itemText(item), key, item.index);
  }

  /** The one commit of a run that commits at its end (`atEnd`, S-113). */
  async commitEnd(run: StoredRun, definition: WorkflowDefinition): Promise<RunCommit | null> {
    return definition.git?.commit === 'atEnd'
      ? this.commit(run, run.workflowName, 'end', null)
      : null;
  }

  /**
   * The commit of a batch taken back before it runs again (S-116).
   *
   * @throws {WorkflowItemStateConflictError} the revert conflicts — the tree is left as it was
   */
  async revertItem(run: StoredRun, item: RunItemRecord): Promise<RunCommit | null> {
    const commit = item.commit as RunCommit | null;
    const git = run.git ?? null;
    if (commit === null || commit.reverted === true || git === null || !git.repository) {
      return commit;
    }
    const outcome = await this.git.revert(git.folder, commit.sha);
    if (outcome.kind === 'conflict') {
      throw new WorkflowItemStateConflictError(run.id, item.index, 'conflict', 'retry');
    }
    return { ...commit, reverted: true };
  }

  private async commit(
    run: StoredRun,
    subject: string,
    key: string,
    item: number | null,
  ): Promise<RunCommit | null> {
    const git = run.git ?? null;
    if (git === null || !git.repository || git.branch === null) {
      return null;
    }
    const trailers = commitTrailers(run.id, key);
    const message = `${subject}\n\n${trailers}`;
    const sha =
      (await this.git.findCommit(git.folder, `Workflow-Item: ${key}`)) ??
      (await this.git.commitAll(git.folder, message));
    if (sha === null) {
      return null;
    }
    await this.trail?.record({
      userId: run.userId,
      kind: 'workflow.committed',
      subjectId: run.id,
      subjectLabel: run.workflowName,
      details: { sha, branch: git.branch, folder: git.folder, item },
      at: this.clock.now(),
    });
    return { sha, branch: git.branch, message };
  }

  /** The branch checked out: [wanted], reused when the preflight said so, or with a suffix (S-123). */
  private async checkedOut(origin: string, wanted: string, choices: GitChoices): Promise<string> {
    if (!(await this.git.branchExists(origin, wanted))) {
      await this.git.createBranch(origin, wanted);
      return wanted;
    }
    if (choices.branch === 'reuse') {
      await this.git.checkout(origin, wanted);
      return wanted;
    }
    let suffix = 2;
    while (await this.git.branchExists(origin, `${wanted}-${String(suffix)}`)) {
      suffix += 1;
    }
    const branch = `${wanted}-${String(suffix)}`;
    await this.git.createBranch(origin, branch);
    return branch;
  }
}

/** The name of a run's branch: the workflow's template, or `workflow/<name>-<short id>`. */
export function branchNameOf(run: StoredRun, definition: WorkflowDefinition): string {
  const template = definition.git?.branch ?? null;
  return template === null
    ? defaultBranchOf(run.workflowName, run.id)
    : interpolate(template, {
        inputs: run.inputs,
        run: { id: run.id, short: shortOf(run.id) },
        workflow: { name: run.workflowName },
      });
}

/** The short id of a run, in names: its last eight letters or digits. */
function shortOf(runId: string): string {
  return runId.replace(/[^a-zA-Z0-9]/g, '').slice(-8);
}
