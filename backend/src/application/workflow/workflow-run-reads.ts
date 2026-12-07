import { WorkflowRunNotFoundError } from '@domain/workflow';
import type { DecisionDesk, RunDecisionFact } from './ports/decision-desk.port';
import type { WorkflowRepository } from './ports/workflow.repository';
import type {
  RunListQuery,
  RunPage,
  StoredRun,
  WorkflowRunRepository,
} from './ports/workflow-run.repository';

/** A run as its record shows it: the run, the hash of the version that ran, its decisions. */
export interface RunRecord {
  readonly run: StoredRun;
  readonly hash: string;
  readonly decisions: readonly RunDecisionFact[];
}

/**
 * What a screen reads of the runs (plan 32, B-30): a page of them, and one whole — what a client
 * reads again after it reconnects, as the watch replays nothing (S-157). Only the caller's: somebody
 * else's run is `404`, as one that does not exist.
 */
export class WorkflowRunReads {
  constructor(
    private readonly runs: WorkflowRunRepository,
    private readonly workflows: WorkflowRepository,
    private readonly desk: DecisionDesk,
  ) {}

  /** @throws {WorkflowRunNotFoundError} none of the caller's */
  async one(runId: string, userId: string): Promise<RunRecord> {
    const run = await this.runs.read(runId, userId);
    if (run === null) {
      throw new WorkflowRunNotFoundError(runId);
    }
    const version = await this.workflows.versionById(run.versionId);
    const decisions = await this.desk.read(
      userId,
      run.decisions.map((link) => link.decisionId),
    );
    return { run, hash: version?.contentHash ?? '', decisions };
  }

  page(query: RunListQuery): Promise<RunPage> {
    return this.runs.list(query);
  }
}
