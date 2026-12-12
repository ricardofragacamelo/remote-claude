import type { PatternMatcher } from '@domain/workflow';
import type { AdmissionOutcome, WorkflowAdmission } from './admission';
import type { TriggerIndex } from './trigger-index';
import type { TriggerFact } from './trigger-fact';
import { answerStepOf, CLAIMED_FACTS } from './answer-claims';
import { triggerMatches } from './trigger-matching';

/** What one fact did: each workflow that reacted, and what the admission said (S-88). */
export interface TriggerOutcome {
  readonly workflowId: string;
  readonly outcome: AdmissionOutcome;
}

/**
 * A fact meets the workflows that are on (plan 32, B-17): every workflow of its owner whose trigger
 * matches gets its own run, through the admission — one fact, as many runs as workflows that match
 * (S-88). A workflow under `permission.requested` only warns; it never answers (§12, S-80).
 */
export class WorkflowTriggers {
  constructor(
    private readonly index: TriggerIndex,
    private readonly admission: WorkflowAdmission,
    private readonly matcher: PatternMatcher,
  ) {}

  async onFact(fact: TriggerFact): Promise<readonly TriggerOutcome[]> {
    const outcomes: TriggerOutcome[] = [];
    for (const entry of this.index.entriesFor(fact.on)) {
      const ours = entry.userId === fact.userId;
      const aimed = fact.workflowId === undefined || fact.workflowId === entry.workflowId;
      // A workflow that answers took the request when it was asked, and created its run then — the
      // fact that arrives after creates none (plan 35, D-12, S-56).
      const claims = CLAIMED_FACTS.has(fact.on) && answerStepOf(entry.definition) !== null;
      if (
        ours &&
        aimed &&
        !claims &&
        triggerMatches(entry.definition.trigger, fact, this.matcher).matches
      ) {
        outcomes.push({
          workflowId: entry.workflowId,
          outcome: await this.admission.admit(entry, fact, null),
        });
      }
    }
    return outcomes;
  }
}
