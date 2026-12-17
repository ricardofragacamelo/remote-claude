import { validateAnswers } from '@domain/permission';
import type {
  HandOverReason,
  PermissionRecommendation,
  PermissionRequest,
  WorkflowAnswerer,
} from '@domain/permission';
import type { Clock } from '@domain/shared';
import type { PermissionBroadcaster } from './ports/permission-broadcaster.port';
import type { PermissionEvents } from './ports/permission-events.port';
import type { PermissionRequestRepository } from './ports/permission-request.repository';
import { handedOverPayload } from './permission-payloads';
import type { PermissionDeadlines } from './permission-deadlines';
import type { PermissionRegistry } from './permission-registry';
import type { PermissionSettings } from './permission-settings';

/** A request a workflow gives back to the person. */
export interface HandOverCommand {
  readonly requestId: string;
  readonly reason: HandOverReason;
  readonly recommendation: PermissionRecommendation | null;
}

/** What to do with a recommendation that does not fit its request: say so — it is dropped. */
export type RecommendationReporter = (requestId: string) => void;

/**
 * A question or a plan a workflow was answering comes back to the person (plan 35, B-07).
 *
 * In this order: the recommendation is checked against the request (never a label that is not an
 * option — S-30); the entity hands it over, once (S-32, S-33); the person's deadline is armed in full,
 * counted from now (D-04); `permission.handedOver` goes to every screen; and only then the push the
 * claim held back, with words of its own (D-05) — none of the question.
 */
export class HandOverToHumanUseCase {
  constructor(
    private readonly registry: PermissionRegistry,
    private readonly requests: PermissionRequestRepository,
    private readonly deadlines: PermissionDeadlines,
    private readonly events: PermissionEvents,
    private readonly broadcaster: PermissionBroadcaster,
    private readonly clock: Clock,
    private readonly settings: PermissionSettings,
    private readonly dropped: RecommendationReporter,
  ) {}

  /** @returns `false` when there was nothing to hand back: unknown, settled or handed back already */
  async execute(command: HandOverCommand): Promise<boolean> {
    const request = this.registry.find(command.requestId);
    if (request === null) {
      return false;
    }
    const recommendation = this.fitting(request, command.recommendation);
    const wait = request.personalWaitMs ?? this.settings.questionTimeoutMs;
    const deadline = new Date(this.clock.now().getTime() + wait);
    if (!request.handOver(command.reason, recommendation, deadline)) {
      return false;
    }

    await this.requests.update(request);
    this.deadlines.arm(request);
    this.announce(request, []);
    this.events.requested({ request, handedOver: true });
    this.events.handedOver({ request, reason: command.reason });
    return true;
  }

  /**
   * Two workflows wanted [request] and none answers (D-11): it already went to the person, with its
   * push and deadline — the screens are told why, and who wanted it.
   */
  async conflict(
    request: PermissionRequest,
    workflows: readonly WorkflowAnswerer[],
  ): Promise<void> {
    if (!request.handOver('conflict', null, request.expiresAt)) {
      return;
    }
    await this.requests.update(request);
    this.announce(request, workflows);
    this.events.handedOver({ request, reason: 'conflict' });
  }

  private announce(request: PermissionRequest, conflict: readonly WorkflowAnswerer[]): void {
    this.broadcaster.publish(request.sessionId, {
      type: 'permission.handedOver',
      payload: handedOverPayload(request, conflict),
    });
  }

  /**
   * [recommendation], when it fits [request]: a question's answers valid against its questions, a
   * plan's decision alone. One that does not fit is dropped, and reported — the request goes without.
   */
  private fitting(
    request: PermissionRequest,
    recommendation: PermissionRecommendation | null,
  ): PermissionRecommendation | null {
    if (recommendation === null) {
      return null;
    }
    const kind = request.interaction?.kind;
    const fits =
      kind === 'plan'
        ? recommendation.answers === undefined && recommendation.decision !== undefined
        : recommendation.decision === undefined && answersFit(request, recommendation);
    if (!fits) {
      this.dropped(request.id);
      return null;
    }
    return recommendation;
  }
}

/** Whether the recommended answers would pass as the person's own. */
function answersFit(request: PermissionRequest, recommendation: PermissionRecommendation): boolean {
  if (recommendation.answers === undefined) {
    return false;
  }
  try {
    validateAnswers(request.interaction, 'allow', recommendation.answers);
    return true;
  } catch {
    return false;
  }
}
