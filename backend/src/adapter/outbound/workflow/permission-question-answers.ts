import type {
  AnswerAsWorkflowUseCase,
  HandOverToHumanUseCase,
  PermissionRegistry,
  PermissionRequestRepository,
} from '@application/permission';
import type {
  ClaimState,
  QuestionAnswerCommand,
  QuestionAnswerResult,
  QuestionAnswers,
} from '@application/workflow';
import { PermissionNotClaimedError, sameAnswerer } from '@domain/permission';
import type {
  HandOverReason,
  PermissionRecommendation,
  WorkflowAnswerer,
} from '@domain/permission';

/**
 * How a run answers the request it took, through the permission module's own use cases (plan 35,
 * B-06, B-07) — never the person's path, which asks for an owner and a device.
 */
export class PermissionQuestionAnswers implements QuestionAnswers {
  constructor(
    private readonly answers: AnswerAsWorkflowUseCase,
    private readonly handOvers: HandOverToHumanUseCase,
    private readonly registry: PermissionRegistry,
    private readonly requests: PermissionRequestRepository | null = null,
  ) {}

  refusals(sessionIds: readonly string[], runId: string, step: string): Promise<number> {
    return this.requests?.countWorkflowRefusals(sessionIds, runId, step) ?? Promise.resolve(0);
  }

  state(requestId: string, answerer: WorkflowAnswerer): ClaimState {
    const request = this.registry.find(requestId);
    if (request === null) {
      return 'unknown';
    }
    if (!request.isPending) {
      return 'settled';
    }
    const claimant = request.handledBy;
    return claimant !== null && sameAnswerer(claimant, answerer) ? 'claimed' : 'handedOver';
  }

  async answer(command: QuestionAnswerCommand): Promise<QuestionAnswerResult> {
    try {
      const outcome = await this.answers.execute(command);
      return outcome.kind;
    } catch (error) {
      if (error instanceof PermissionNotClaimedError) {
        return 'notClaimed';
      }
      throw error;
    }
  }

  handOver(
    requestId: string,
    reason: HandOverReason,
    recommendation: PermissionRecommendation | null,
  ): Promise<boolean> {
    return this.handOvers.execute({ requestId, reason, recommendation });
  }
}
