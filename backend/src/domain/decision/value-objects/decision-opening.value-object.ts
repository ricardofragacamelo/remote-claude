import type { UserId } from '@domain/auth';
import type { DecisionEvidence, DecisionQuestion } from './decision-question.value-object';
import type { DecisionBlocks, DecisionOnDeadline } from './decision-status.value-object';

/** What whoever opens a decision gives (plan 31, B-06). */
export interface DecisionOpening {
  readonly userId: UserId;
  /** Where it came from — `explicit` here; the workflow brings its own (plan 32). */
  readonly source: string;
  /** Opaque to the box: what whoever opened it needs to find it again. */
  readonly sourceRef: Readonly<Record<string, unknown>> | null;
  /** The same key, the same decision: opening is idempotent (S-25). */
  readonly idempotencyKey: string;
  readonly title: string;
  readonly context: string | null;
  readonly questions: readonly DecisionQuestion[];
  readonly evidence: readonly DecisionEvidence[];
  readonly blocks: DecisionBlocks | null;
  readonly deadline: Date | null;
  readonly onDeadline: DecisionOnDeadline | null;
}
