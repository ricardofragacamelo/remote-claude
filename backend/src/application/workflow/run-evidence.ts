import { WorkflowEvidenceNotFoundError, WorkflowRunNotFoundError } from '@domain/workflow';
import type { GitPort } from './ports/git.port';
import type { RunSnapshots } from './ports/run-exchange.port';
import type {
  RunItemRecord,
  StoredRun,
  WorkflowRunRepository,
} from './ports/workflow-run.repository';

/** A log of a run, as a screen shows it: the whole text the run kept, and whether it was cut. */
export interface RunLogText {
  readonly name: string;
  readonly text: string;
  /** The run kept only the start and the end of it (S-194). */
  readonly truncated: boolean;
  /** Its size before it was kept. */
  readonly size: number;
}

/** A diff of a run: of one batch's commit, or of the whole branch of the run. */
export interface RunDiffText {
  readonly text: string;
  /** Cut at the ceiling of the git port. */
  readonly truncated: boolean;
  /** The commit, or the first revision of the range, the diff starts from. */
  readonly from: string;
  /** The end of the range — `null` for the diff of one commit. */
  readonly to: string | null;
}

/** A run that is none of the caller's answers as one that does not exist (S-07 of plan 33). */
function notFound(runId: string): never {
  throw new WorkflowRunNotFoundError(runId);
}

/** The sha of a batch's commit, when it left one that no remediation took back. */
function shaOf(item: RunItemRecord): string | null {
  const commit = item.commit as { readonly sha?: unknown; readonly reverted?: unknown } | null;
  return commit !== null && typeof commit.sha === 'string' && commit.reverted !== true
    ? commit.sha
    : null;
}

/**
 * What backs a run's errors and batches, for a screen to show (plan 34, B-31, B-32): the text of a
 * log the run kept — the verification of a batch — and the diff of a batch or of the run's branch.
 * Both are the caller's only: somebody else's run answers as one that does not exist. Nothing here
 * writes, and the diff never leaves the folder the run already works in.
 */
export class WorkflowRunEvidence {
  constructor(
    private readonly runs: WorkflowRunRepository,
    private readonly snapshots: RunSnapshots,
    private readonly git: GitPort,
  ) {}

  /**
   * @throws {WorkflowRunNotFoundError} none of the caller's
   * @throws {WorkflowEvidenceNotFoundError} the run kept no log [name] (`noLog`)
   */
  async log(runId: string, userId: string, name: string): Promise<RunLogText> {
    const snapshot = (await this.snapshots.open(runId, userId)) ?? notFound(runId);
    try {
      const entry = snapshot.logs.find((candidate) => candidate.name === name);
      if (entry === undefined) {
        throw new WorkflowEvidenceNotFoundError(runId, 'noLog');
      }
      const decoder = new TextDecoder();
      let text = '';
      for await (const piece of snapshot.log(name)) {
        text += decoder.decode(piece, { stream: true });
      }
      text += decoder.decode();
      return { name, text, truncated: entry.truncated, size: entry.size };
    } finally {
      await snapshot.close();
    }
  }

  /**
   * The diff of batch [item] — its commit —, or, with `null`, of the whole work of the run: from
   * before its first commit to the tip of its branch; a run that commits at its end, that commit.
   *
   * @throws {WorkflowRunNotFoundError} none of the caller's
   * @throws {WorkflowEvidenceNotFoundError} the run works outside git (`noGit`), or left no commit
   *   there (`noCommit`)
   */
  async diff(runId: string, userId: string, item: number | null): Promise<RunDiffText> {
    const run = (await this.runs.read(runId, userId)) ?? notFound(runId);
    const git = run.git ?? null;
    if (git === null || !git.repository) {
      throw new WorkflowEvidenceNotFoundError(runId, 'noGit');
    }
    return item === null
      ? this.branchDiff(run, git.folder, git.branch)
      : this.itemDiff(run, git.folder, item);
  }

  private async itemDiff(run: StoredRun, folder: string, index: number): Promise<RunDiffText> {
    // The last visit of the loop that has the batch: a loop visited again has batches of its own.
    const sha =
      run.items
        .filter((candidate) => candidate.index === index)
        .map(shaOf)
        .findLast((candidate) => candidate !== null) ?? null;
    if (sha === null) {
      throw new WorkflowEvidenceNotFoundError(run.id, 'noCommit');
    }
    const diff = await this.git.diff(folder, sha);
    return { ...diff, from: sha, to: null };
  }

  private async branchDiff(
    run: StoredRun,
    folder: string,
    branch: string | null,
  ): Promise<RunDiffText> {
    const first = run.items.map(shaOf).find((candidate) => candidate !== null) ?? null;
    if (first !== null && branch !== null) {
      const from = `${first}~1`;
      return { ...(await this.git.diff(folder, from, branch)), from, to: branch };
    }
    // A run that commits once, at its end (S-113): its commit carries the run's trailer.
    const end = await this.git.findCommit(folder, `Workflow-Run: ${run.id}`);
    if (end === null) {
      throw new WorkflowEvidenceNotFoundError(run.id, 'noCommit');
    }
    return { ...(await this.git.diff(folder, end)), from: end, to: null };
  }
}
