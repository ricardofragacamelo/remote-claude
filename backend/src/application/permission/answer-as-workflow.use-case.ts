import {
  PermissionAnswersInvalidError,
  PermissionNotClaimedError,
  PermissionReasonRequiredError,
  sameAnswerer,
  validateAnswers,
} from '@domain/permission';
import type {
  PermissionDecision,
  PermissionRecommendation,
  PermissionRequest,
  PermissionResolution,
  QuestionAnswer,
  WorkflowAnswerer,
} from '@domain/permission';
import type { PermissionMode } from '@domain/session';
import type { Clock } from '@domain/shared';
import type { HandOverToHumanUseCase } from './hand-over-to-human.use-case';
import type { SessionModeSetter } from './ports/session-mode-setter.port';
import type { PermissionRegistry } from './permission-registry';
import type { PermissionSettlement } from './settle-permission';

/** A workflow's answer to a question or a plan it took (plan 35, B-06). */
export interface WorkflowAnswerCommand {
  readonly requestId: string;
  readonly answerer: WorkflowAnswerer;
  readonly decision: PermissionDecision;
  /** A question: the answers, by question. */
  readonly answers?: readonly QuestionAnswer[];
  /** A refusal: why — what the agent reads to try again. */
  readonly reason?: string | null;
  /** A plan approved: the mode the session goes on in (D-14) — `ask` when absent. */
  readonly thenMode?: PermissionMode | null;
  /** What goes to the person with it, should the answer not fit and the request go back. */
  readonly recommendation?: PermissionRecommendation | null;
}

/** What the answer came to. */
export type WorkflowAnswerOutcome =
  | { readonly kind: 'answered'; readonly resolution: PermissionResolution }
  /** Somebody answered first — the person, most likely (S-24): this answer is a no-op. */
  | { readonly kind: 'answeredBefore'; readonly resolution: PermissionResolution }
  /** It did not fit the request, and the request went back to the person. */
  | { readonly kind: 'handedOver' };

/** The modes a plan a workflow approved may go on in: never Permitir tudo (D-14). */
const MODES_AFTER_PLAN: ReadonlySet<PermissionMode> = new Set(['ask', 'acceptEdits']);

/**
 * A workflow answering a question or a plan it took (plan 35, B-06) — the path the workflow module
 * calls, and not the person's `ResolvePermissionUseCase`, which needs an owner and a device.
 *
 * The answer is held to the person's rules: the same `validateAnswers`, a refusal says why, and the
 * first answer wins, through the one `PermissionSettlement`. It is settled with `auto: true`,
 * `via: 'workflow'`, the owner as the author — as a rule's owner is — and `answeredBy`. An answer
 * that does not fit, or a plan that would go on in Permitir tudo, sends the request back to the person
 * instead of settling anything.
 */
export class AnswerAsWorkflowUseCase {
  constructor(
    private readonly registry: PermissionRegistry,
    private readonly settlement: PermissionSettlement,
    private readonly handOver: HandOverToHumanUseCase,
    private readonly clock: Clock,
    private readonly modes: SessionModeSetter | null = null,
  ) {}

  /**
   * @throws {PermissionNotClaimedError} a request this workflow did not take (S-26)
   * @throws {PermissionReasonRequiredError} a refusal with no reason (S-22)
   */
  async execute(command: WorkflowAnswerCommand): Promise<WorkflowAnswerOutcome> {
    const request = this.claimed(command);
    if (request.resolution !== null) {
      return { kind: 'answeredBefore', resolution: request.resolution };
    }
    const answers = this.answersOf(request, command);
    const thenMode = command.thenMode ?? 'ask';
    if (answers === undefined || !MODES_AFTER_PLAN.has(thenMode)) {
      await this.handOver.execute({
        requestId: request.id,
        reason: 'invalidAnswer',
        recommendation: command.recommendation ?? null,
      });
      return { kind: 'handedOver' };
    }
    return this.settle(request, command, answers, thenMode);
  }

  /**
   * The request [command] answers, when it is this workflow's: settled already by somebody (the
   * caller says so), or still taken by this very workflow and run.
   *
   * @throws {PermissionNotClaimedError} unknown, handed back, or taken by another (S-26, S-84)
   * @throws {PermissionReasonRequiredError} a refusal with no reason (S-22)
   */
  private claimed(command: WorkflowAnswerCommand): PermissionRequest {
    const request = this.registry.find(command.requestId);
    if (request === null) {
      throw new PermissionNotClaimedError(command.requestId);
    }
    if (request.resolution !== null) {
      return request;
    }
    const claimant = request.handledBy;
    if (claimant === null || !sameAnswerer(claimant, command.answerer)) {
      throw new PermissionNotClaimedError(command.requestId);
    }
    const reason = command.reason ?? null;
    if (command.decision === 'deny' && (reason === null || reason.trim().length === 0)) {
      throw new PermissionReasonRequiredError(request.id);
    }
    return request;
  }

  private async settle(
    request: PermissionRequest,
    command: WorkflowAnswerCommand,
    answers: readonly QuestionAnswer[] | null,
    thenMode: PermissionMode,
  ): Promise<WorkflowAnswerOutcome> {
    const settling = await this.settlement.settle(
      request,
      {
        decision: command.decision,
        // A refusal's reason was checked with the claim: it is there, and it is not blank.
        reason: command.decision === 'deny' ? String(command.reason) : null,
        scope: 'once',
        resolvedBy: request.userId,
        resolvedFrom: null,
        auto: true,
        via: 'workflow',
        answeredBy: command.answerer,
        ...(answers === null ? {} : { answers }),
        at: this.clock.now(),
      },
      { announce: true },
    );
    // Nothing awaits between the check of the claim and the entity deciding — the settlement decides
    // first, synchronously —, so this answer is the one that counts.
    if (request.interaction?.kind === 'plan' && command.decision === 'allow') {
      await this.modes?.set(request.sessionId, thenMode, request.userId);
    }
    return { kind: 'answered', resolution: settling.resolution };
  }

  /**
   * The answers as the person's would be, in the order of the questions — `null` when there are none
   * to give (a plan, a refusal); `undefined` when they do not fit (S-20).
   */
  private answersOf(
    request: PermissionRequest,
    command: WorkflowAnswerCommand,
  ): readonly QuestionAnswer[] | null | undefined {
    try {
      return validateAnswers(request.interaction, command.decision, command.answers ?? null);
    } catch (error) {
      if (error instanceof PermissionAnswersInvalidError) {
        return undefined;
      }
      throw error;
    }
  }
}
