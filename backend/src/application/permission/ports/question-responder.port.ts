import type { PermissionRequest, WorkflowAnswerer } from '@domain/permission';

/** What a workflow said about a question or a plan put to it (plan 35, B-05). */
export type ClaimOutcome =
  /** One workflow takes it, and answers within [respondWithinMs]. */
  | {
      readonly kind: 'claimed';
      readonly answerer: WorkflowAnswerer;
      readonly respondWithinMs: number;
    }
  /** Two or more wanted it: none answers, and the person is told who (D-11). */
  | { readonly kind: 'conflict'; readonly workflows: readonly WorkflowAnswerer[] }
  /** Nobody: the request goes on as it always did. */
  | { readonly kind: 'none' }
  /**
   * Refused at once, with [reason] for the agent — the question of a responder itself, which answers
   * `unsure` rather than ask (D-15): never taken, never put to the person.
   */
  | { readonly kind: 'refused'; readonly reason: string };

/**
 * Who may answer a question or a plan instead of the person (plan 35, ADR-030).
 *
 * `permission` declares it and `workflow` implements it, in an adapter: `permission` never imports
 * `workflow`. Asked only about a request `claimable()` says yes to — a question or a plan, never a
 * tool — and with the whole request, its owner included: a workflow answers only its owner's
 * sessions (D-08).
 */
export interface QuestionResponder {
  claim(request: PermissionRequest): Promise<ClaimOutcome>;
}

/** The responder of an installation with no workflow module: nobody claims anything. */
export const NO_QUESTION_RESPONDER: QuestionResponder = {
  claim: () => Promise.resolve({ kind: 'none' }),
};

/**
 * The responder the permission module asks — the null one until the workflow module puts its own in
 * place at boot. A slot rather than an injection, so `permission` is built before `workflow` and
 * never depends on it.
 */
export class QuestionResponders implements QuestionResponder {
  private delegate: QuestionResponder = NO_QUESTION_RESPONDER;

  use(responder: QuestionResponder): void {
    this.delegate = responder;
  }

  claim(request: PermissionRequest): Promise<ClaimOutcome> {
    return this.delegate.claim(request);
  }
}

export const QUESTION_RESPONDER = Symbol('QuestionResponder');
