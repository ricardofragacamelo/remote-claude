/** Which rule an opening broke. */
export type DecisionOpeningRule =
  | 'titleBlank'
  | 'titleTooLong'
  | 'contextTooLong'
  | 'questionCount'
  | 'questionIdBlank'
  | 'questionRepeated'
  | 'promptBlank'
  | 'optionCount'
  | 'optionsNotAsked'
  | 'optionIdBlank'
  | 'optionRepeated'
  | 'labelBlank'
  | 'recommendationUnknownOption'
  | 'recommendationNotFit'
  | 'notFullyRecommended'
  | 'deadlinePast'
  | 'onDeadlineWithoutDeadline'
  | 'deadlineWithoutOnDeadline'
  | 'evidenceCount'
  | 'blocksSession'
  | 'idempotencyKeyBlank'
  | 'itemsNotAsked'
  | 'itemsCount';

/** One broken rule, and where — the question, or `decision` for the whole of it. */
export interface DecisionOpeningProblem {
  readonly rule: DecisionOpeningRule;
  readonly at: string;
}

/**
 * A decision that cannot be drawn, refused when it is opened (B-04).
 *
 * Not a `DomainError`: it is never a client's fault. Whoever opens decisions is code of this backend
 * — the workflow engine, a test fixture — and an opening it got wrong is a bug of it, which reaches
 * the log and answers `500` if it ever reached a route.
 */
export class DecisionInvalidError extends Error {
  constructor(readonly problems: readonly DecisionOpeningProblem[]) {
    super(
      `decision refused: ${problems.map((problem) => `${problem.rule}@${problem.at}`).join(', ')}`,
    );
    this.name = 'DecisionInvalidError';
  }
}
