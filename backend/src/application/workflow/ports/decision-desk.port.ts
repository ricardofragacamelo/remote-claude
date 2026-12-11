/** A decision a `decision.request` step opens in the box of plan 31 (plan 32, B-28, D-27). */
export interface WorkflowDecisionRequest {
  readonly userId: string;
  readonly runId: string;
  readonly workflowName: string;
  /** Who opened it — the entry of the step: the same entry, the same decision (S-25 of plan 31). */
  readonly step: string;
  readonly seq: number;
  readonly attempt: number;
  /** The decision of an error a batch escalated (plan 34, B-18) — its answer is a remediation. */
  readonly escalation?: boolean;
  readonly title: string;
  /** The key of the title when the engine opens the decision itself (plan 34, D-41). */
  readonly titleKey?: string;
  readonly titleParams?: Readonly<Record<string, string>>;
  readonly context: string | null;
  /** The questions as the workflow writes them (§10.2) — the desk draws them in the box's shape. */
  readonly questions: readonly Readonly<Record<string, unknown>>[];
  readonly evidence: readonly { readonly kind: string; readonly ref: string }[];
  readonly blocks: 'run' | 'item' | null;
  readonly deadline: Date | null;
  readonly onDeadline: 'recommended' | 'stop' | null;
}

/** Where a decision a run opened comes from, in the box: what its answer names to find the run. */
export const WORKFLOW_DECISION_SOURCE = 'workflow';

/**
 * The box of decisions of plan 31, as a run reaches it (D-27): `workflow` never imports `decision`.
 * The answer comes back on the bus, as `decision.answered`.
 */
export interface DecisionDesk {
  /**
   * Opens the decision — idempotent by the entry of the step.
   *
   * @returns its id
   * @throws when the box refused it
   */
  open(request: WorkflowDecisionRequest): Promise<string>;

  /** The decisions [ids] of [userId], as a run's record shows them — those that are gone are left out. */
  read(userId: string, ids: readonly string[]): Promise<readonly RunDecisionFact[]>;

  /** Withdraws [decisionId] — what it asked was answered another way; one already closed stays. */
  supersede(decisionId: string, reason: string): Promise<void>;
}

/** A decision a run opened, as its record shows it (run@1). */
export interface RunDecisionFact {
  readonly id: string;
  readonly title: string;
  /** The key of the title, when the engine opened it (plan 34, D-41), and its parameters. */
  readonly titleKey?: string | null;
  readonly titleParams?: Readonly<Record<string, string>> | null;
  readonly status: string;
  readonly answers: readonly Readonly<Record<string, unknown>>[] | null;
  readonly by: string | null;
  readonly from: string | null;
  readonly at: Date | null;
}
