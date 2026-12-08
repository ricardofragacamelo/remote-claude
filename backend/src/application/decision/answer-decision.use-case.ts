import type { UserId } from '@domain/auth';
import {
  DecisionAlreadyAnsweredError,
  DecisionGoneError,
  DecisionNotAnswerableHereError,
  DecisionNotFoundError,
  DecisionNotOwnedError,
  DecisionOfImportedRunError,
  validateDecisionAnswer,
} from '@domain/decision';
import type {
  Decision,
  DecisionAnswer,
  DecisionAuthor,
  DecisionChannel,
  DecisionGoneReason,
} from '@domain/decision';
import type { Clock } from '@domain/shared';
import type { RecordAuditEventUseCase } from '@application/audit';
import { ownedDecision } from './decision-lookup';
import { projectedRequestId, viewOf } from './decision-view';
import type { DecisionView } from './decision-view';
import type { DecisionEvents } from './ports/decision-events.port';
import type { DecisionRepository } from './ports/decision.repository';
import type { PendingPermissions } from './ports/pending-permissions.port';

/** Who answers, and from where — the device fence already passed at the edge (D-06). */
export interface DecisionAnswerer {
  readonly userId: UserId;
  readonly from: DecisionChannel;
  /** The phone that answered; `null` for a browser. */
  readonly deviceId: string | null;
  /** The address of the caller, for the trail (plan 14, D-06). */
  readonly address: string | null;
}

/** One person answering one decision. */
export interface AnswerDecisionCommand {
  readonly decisionId: string;
  readonly answers: readonly DecisionAnswer[];
  readonly answerer: DecisionAnswerer;
}

/**
 * One person answering one decision of the box (B-06).
 *
 * The refusals, each a different way of getting it wrong: a projected permission request is answered
 * by `permission.resolve`, never here (`409`, D-07); none with that id (`404`); somebody else's
 * (`403`); withdrawn, cancelled or expired (`410`, with the reason); already answered (`409`, with who
 * won — D-16); answers that do not fit (`422`, and it stays open). Then the write behind
 * `status = 'open'`, the event, and the trail.
 */
export class AnswerDecisionUseCase {
  constructor(
    private readonly decisions: DecisionRepository,
    private readonly pending: PendingPermissions,
    private readonly events: DecisionEvents,
    private readonly trail: RecordAuditEventUseCase,
    private readonly clock: Clock,
  ) {}

  async execute(command: AnswerDecisionCommand): Promise<DecisionView> {
    const decision = await this.answerable(command.decisionId, command.answerer.userId);
    const answers = validateDecisionAnswer(decision.questions, command.answers);

    return this.write(decision, answers, command.answerer, 'user');
  }

  /**
   * The decision, if it is one this person may answer here and still open.
   *
   * @throws {DecisionNotAnswerableHereError} a projected request of this person
   * @throws {DecisionNotFoundError} none with that id
   * @throws {DecisionNotOwnedError} somebody else's
   * @throws {DecisionGoneError} withdrawn, cancelled or expired
   * @throws {DecisionAlreadyAnsweredError} answered already
   * @throws {DecisionOfImportedRunError} one that came with an imported run
   */
  async answerable(decisionId: string, userId: UserId): Promise<Decision> {
    const requestId = projectedRequestId(decisionId);
    if (requestId !== null) {
      this.refuseProjected(decisionId, requestId, userId);
    }

    const decision = await ownedDecision(this.decisions, decisionId, userId);
    if (decision.isImported) {
      // It came with an imported run: history, answered or not at its origin (plan 33, B-16).
      throw new DecisionOfImportedRunError(decisionId);
    }
    ensureOpen(decision);

    return decision;
  }

  /**
   * Writes answers already checked, behind `status = 'open'`; the race lost is the refusal of
   * whoever won it.
   */
  async write(
    decision: Decision,
    answers: readonly DecisionAnswer[],
    answerer: DecisionAnswerer,
    author: DecisionAuthor,
  ): Promise<DecisionView> {
    const at = this.clock.now();
    const next = decision.answer(answers, {
      author,
      from: answerer.from,
      deviceId: answerer.deviceId,
      at,
    });
    const settled = await this.decisions.settle(next);

    if (!settled.won) {
      ensureOpen(settled.decision);
    }

    const view = viewOf(settled.decision);
    this.events.answered(view);
    await this.trail.execute({
      userId: answerer.userId,
      kind: 'decision.answered',
      subjectId: view.id,
      subjectLabel: view.title,
      details: {
        source: view.source,
        answeredFrom: answerer.from,
        deviceId: answerer.deviceId,
        address: answerer.address,
        // The options chosen, by question — never a text: it may be long, and it is the person's.
        choices: answers.map((answer) => ({
          questionId: answer.questionId,
          selected: [...answer.selected],
          withText: answer.text !== null,
          withOther: answer.other !== null,
        })),
      },
      at,
    });

    return view;
  }

  private refuseProjected(decisionId: string, requestId: string, userId: UserId): never {
    const request = this.pending.find(requestId);
    if (request === null) {
      throw new DecisionNotFoundError(decisionId);
    }
    if (request.userId !== userId.value) {
      throw new DecisionNotOwnedError(decisionId);
    }

    throw new DecisionNotAnswerableHereError(decisionId);
  }
}

/**
 * @throws {DecisionGoneError} the decision ended with no answer
 * @throws {DecisionAlreadyAnsweredError} the decision was answered
 */
function ensureOpen(decision: Decision): void {
  if (decision.status === 'answered') {
    const winner = decision.winner;
    if (winner !== null) {
      throw new DecisionAlreadyAnsweredError(decision.id, winner);
    }
  }
  if (!decision.isOpen) {
    throw new DecisionGoneError(decision.id, decision.status as DecisionGoneReason);
  }
}
