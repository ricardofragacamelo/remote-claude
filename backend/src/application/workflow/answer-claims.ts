import { ANSWER_ACTIONS, respondWithinOf } from '@domain/workflow';
import type { PatternMatcher, WorkflowDefinition, WorkflowStep } from '@domain/workflow';
import type { WorkflowAdmission } from './admission';
import type { WorkflowRepository } from './ports/workflow.repository';
import type { IndexedWorkflow, TriggerIndex } from './trigger-index';
import type { TriggerFact } from './trigger-fact';
import { triggerMatches } from './trigger-matching';

/** A workflow, as a claim names it. */
export interface ClaimingWorkflow {
  readonly workflowId: string;
  readonly workflowName: string;
}

/** What the workflows of the owner said of a question or a plan (plan 35, B-10). */
export type AnswerClaim =
  | {
      readonly kind: 'claimed';
      readonly workflowId: string;
      readonly workflowName: string;
      readonly runId: string;
      readonly step: string;
      readonly respondWithinMs: number;
    }
  | { readonly kind: 'conflict'; readonly workflows: readonly ClaimingWorkflow[] }
  | { readonly kind: 'none'; readonly reason: string };

/** Why a workflow that would have answered did not — said in the log, never silent. */
export type ClaimObserver = (workflowId: string, requestId: string, reason: string) => void;

/** The step that answers, in the top-level flow — the one a claim runs to (D-12). */
export function answerStepOf(definition: WorkflowDefinition): WorkflowStep | null {
  return [...definition.steps.values()].find((step) => ANSWER_ACTIONS.has(step.action)) ?? null;
}

/** The facts a workflow with an answer step reacts to by claiming, not through the bus (D-12). */
export const CLAIMED_FACTS: ReadonlySet<string> = new Set([
  'session.questionAsked',
  'session.planProposed',
]);

/**
 * The workflows that conflicted, by workflow — what the list of workflows marks (D-11), until the
 * workflow is changed or answers alone again.
 */
export class AnswerConflicts {
  private readonly conflicts = new Map<string, readonly ClaimingWorkflow[]>();

  mark(workflows: readonly ClaimingWorkflow[]): void {
    for (const workflow of workflows) {
      this.conflicts.set(
        workflow.workflowId,
        workflows.filter((other) => other.workflowId !== workflow.workflowId),
      );
    }
  }

  clear(workflowId: string): void {
    this.conflicts.delete(workflowId);
  }

  /** The workflows [workflowId] conflicted with, last time — empty when it did not. */
  of(workflowId: string): readonly ClaimingWorkflow[] {
    return this.conflicts.get(workflowId) ?? [];
  }
}

/**
 * Which workflow of the owner takes a question or a plan of a session (plan 35, B-10): the active
 * ones whose trigger is the fact's, whose `where` matches it and that have a step that answers. One
 * → its run is created now, in `queued`, under the key `(workflowId, answer:<requestId>)` — the
 * claim is the trigger (D-12). Two or more → nobody, and both are marked (D-11). A workflow that may
 * not run now — the switch, the depth, the rate, its concurrency — does not claim: the request goes
 * to the person as if it did not exist.
 */
export class AnswerClaims {
  constructor(
    private readonly index: TriggerIndex,
    private readonly admission: WorkflowAdmission,
    private readonly workflows: WorkflowRepository,
    private readonly matcher: PatternMatcher,
    readonly conflicts: AnswerConflicts,
    private readonly observe: ClaimObserver,
  ) {}

  /** @param fact the request as its trigger reads it — `on`, the owner, the session, the depth */
  async claim(requestId: string, fact: TriggerFact): Promise<AnswerClaim> {
    const candidates = this.index
      .entriesFor(fact.on)
      .filter(
        (entry) =>
          entry.userId === fact.userId &&
          answerStepOf(entry.definition) !== null &&
          triggerMatches(entry.definition.trigger, fact, this.matcher).matches,
      );
    if (candidates.length > 1) {
      const workflows = candidates.map(claiming);
      this.conflicts.mark(workflows);
      return { kind: 'conflict', workflows };
    }
    const entry = candidates[0];
    if (entry === undefined) {
      return { kind: 'none', reason: 'noWorkflow' };
    }
    return this.admitted(requestId, entry, fact);
  }

  private async admitted(
    requestId: string,
    entry: IndexedWorkflow,
    fact: TriggerFact,
  ): Promise<AnswerClaim> {
    if (await this.workflows.paused(entry.userId)) {
      this.observe(entry.workflowId, requestId, 'paused');
      return { kind: 'none', reason: 'paused' };
    }
    const outcome = await this.admission.admit(entry, fact, null, true);
    if (outcome.kind !== 'created') {
      const reason = outcome.kind === 'discarded' ? outcome.reason : outcome.kind;
      this.observe(entry.workflowId, requestId, reason);
      return { kind: 'none', reason };
    }
    this.conflicts.clear(entry.workflowId);
    const step = answerStepOf(entry.definition) as WorkflowStep;
    return {
      kind: 'claimed',
      workflowId: entry.workflowId,
      workflowName: entry.name,
      runId: outcome.runId,
      step: step.name,
      respondWithinMs: respondWithinOf(step),
    };
  }
}

function claiming(entry: IndexedWorkflow): ClaimingWorkflow {
  return { workflowId: entry.workflowId, workflowName: entry.name };
}
