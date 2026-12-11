import type { CancelScheduled, Scheduler } from '@application/shared';
import type { PendingInteraction } from './ports/workflow-action.port';
import type { WorkflowRunExecutor } from './run-executor';

/** One question a session of a run is holding, until it is answered or its `holdFor` runs out. */
interface Held {
  readonly runId: string;
  readonly sessionId: string;
  readonly cancel: CancelScheduled;
}

/**
 * The short wait of a run's session (plan 34, B-24; proposal §10.5): a question, a plan or a tool
 * outside the rules is held live for its step's `holdFor`; answered before, the session goes on as
 * it is (S-144); not answered, it parks (S-145). Answered and parking at the same instant, one of
 * the two wins in the run's line — never both, never neither (S-146).
 *
 * The holds live in memory: a session dies with the process, and the run is then `interrupted`, as
 * any other (32 · B-22). A parked one waits in the database (S-150).
 */
export class RunParking {
  private readonly holds = new Map<string, Held>();

  constructor(
    private readonly executor: WorkflowRunExecutor,
    private readonly scheduler: Scheduler,
  ) {}

  /** [sessionId] of [runId] asked a person [interaction]: held for its step's `holdFor`. */
  async asked(runId: string, sessionId: string, interaction: PendingInteraction): Promise<void> {
    const holdFor = await this.executor.holdForAt(runId, sessionId);
    if (holdFor === null) {
      return;
    }
    const key = interaction.requestId;
    const cancel = this.scheduler.after(holdFor, () => {
      void this.executor
        .park(runId, sessionId, interaction, () => this.holds.has(key))
        .finally(() => this.holds.delete(key));
    });
    this.holds.set(key, { runId, sessionId, cancel });
  }

  /** The request [requestId] was answered — by a person, a rule, or its session's end. */
  settled(requestId: string): void {
    this.holds.get(requestId)?.cancel();
    this.holds.delete(requestId);
  }

  /** How many questions are held now — what the diagnosis counts (B-26). */
  get size(): number {
    return this.holds.size;
  }
}
