import type { Clock } from '@domain/shared';
import { WorkflowRunNotFoundError } from '@domain/workflow';
import type { WorkflowExchangeCodec } from './ports/workflow-exchange.port';
import { toRunRecord } from './run-record';
import type { RunRecord } from './run-record';
import type { DecisionDesk } from './ports/decision-desk.port';
import type { WorkflowRepository } from './ports/workflow.repository';
import type { RunListQuery, RunPage, WorkflowRunRepository } from './ports/workflow-run.repository';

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
    private readonly codec: WorkflowExchangeCodec,
    private readonly clock: Clock,
  ) {}

  /**
   * The record of one run as `run@1` text (B-31, D-29) — what the tab Text shows, without the header
   * plan 33 adds. @throws {WorkflowRunNotFoundError} none of the caller's
   */
  async text(runId: string, userId: string): Promise<string> {
    return this.codec.runText(toRunRecord(await this.one(runId, userId), this.clock.now()));
  }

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
