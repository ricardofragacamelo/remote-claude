import {
  runErrorOf,
  WorkflowBuilderRunNotFailedError,
  WorkflowRunImportedError,
  WorkflowRunNotFoundError,
} from '@domain/workflow';
import type { RunError } from '@domain/workflow';
import type { WorkflowRepository } from '../ports/workflow.repository';
import type {
  RunStepRecord,
  StoredRun,
  WorkflowRunRepository,
} from '../ports/workflow-run.repository';
import { lastWorkspace } from '../run-items';

/** One step the run went through, as the diagnosis reads it. */
export interface FailurePathEntry {
  readonly step: string;
  readonly action: string;
  readonly status: string;
  readonly visit: number;
  readonly batch: number | null;
}

/** A run that failed, as the assistant explains it (plan 41, D-05): never its logs (S-29). */
export interface BuilderFailure {
  readonly runId: string;
  readonly workflowId: string | null;
  readonly version: number;
  /** The text of the version that ran — `''` when it is gone. */
  readonly source: string;
  readonly path: readonly FailurePathEntry[];
  /** The step whose error it is, and the error — `null` when the run failed without one. */
  readonly step: string | null;
  readonly error: RunError | null;
  /** The folder of the step that failed, or the last one the run used (D-18). */
  readonly workspace: string | null;
}

/** The states a run with an error may be asked about: it failed, or it stopped with one (D-05). */
const STOPPED: readonly string[] = ['failed', 'stopped', 'interrupted'];

/** The entry whose error explains the run: the last one still open, or the last one. */
function failedEntry(run: StoredRun): RunStepRecord | null {
  const failed = run.steps.filter((entry) => runErrorOf(entry.error) !== null);
  return failed.filter((entry) => runErrorOf(entry.error)?.open).at(-1) ?? failed.at(-1) ?? null;
}

/** Whether [run] has a failure to explain: failed, or stopped by an error. */
function didFail(run: StoredRun, entry: RunStepRecord | null): boolean {
  return run.status === 'failed' || (STOPPED.includes(run.status) && entry !== null);
}

/** The folder [entry] worked in, or the last one of the run before it, or where it works with git. */
function folderOf(run: StoredRun, entry: RunStepRecord | null): string | null {
  const own = entry?.session?.workspace;
  return typeof own === 'string' && own !== ''
    ? own
    : (lastWorkspace(run) ?? run.git?.folder ?? null);
}

/** [run], when it is there and ran here — an imported one has no text here to fix (D-19). */
function ownNative(runId: string, run: StoredRun | null): StoredRun {
  if (run?.origin === 'imported') {
    throw new WorkflowRunImportedError(runId);
  }
  if (run === null) {
    throw new WorkflowRunNotFoundError(runId);
  }
  return run;
}

/** Reads the failure of a run, for a `diagnose` conversation (plan 41, B-06). */
export class BuilderFailures {
  constructor(
    private readonly runs: Pick<WorkflowRunRepository, 'read'>,
    private readonly workflows: Pick<WorkflowRepository, 'versionById'>,
  ) {}

  /**
   * @throws {WorkflowRunNotFoundError} none of the person's — never saying it exists (S-31)
   * @throws {WorkflowRunImportedError} it ran elsewhere: there is no text here to fix (D-19, S-32)
   * @throws {WorkflowBuilderRunNotFailedError} it went well, or is still going (S-30)
   */
  async read(runId: string, userId: string): Promise<BuilderFailure> {
    const run = ownNative(runId, await this.runs.read(runId, userId));
    const entry = failedEntry(run);
    if (!didFail(run, entry)) {
      throw new WorkflowBuilderRunNotFailedError(runId, run.status);
    }
    const version = await this.workflows.versionById(run.versionId);
    return {
      runId,
      workflowId: run.workflowId,
      version: run.version,
      source: version?.source ?? '',
      path: run.steps.map((step) => ({
        step: step.step,
        action: step.action,
        status: step.status,
        visit: step.visit,
        batch: step.item?.index ?? null,
      })),
      step: entry?.step ?? null,
      error: entry === null ? null : runErrorOf(entry.error),
      workspace: folderOf(run, entry),
    };
  }
}
