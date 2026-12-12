import type { ClaimOutcome, QuestionResponder } from '@application/permission';
import { factSubjectOf, type SessionRegistry } from '@application/session';
import type { AnswerClaims, TriggerFact } from '@application/workflow';
import type { PermissionRequest } from '@domain/permission';

/**
 * The workflow module's answer to the permission module's question "does a workflow take this?"
 * (plan 35, B-10): the request becomes the fact its trigger reads — `session.questionAsked` or
 * `session.planProposed`, with the session as a trigger sees it —, and {@link AnswerClaims} says who
 * takes it. A request of a session no longer live is nobody's.
 */
export class WorkflowQuestionResponder implements QuestionResponder {
  constructor(
    private readonly claims: AnswerClaims,
    private readonly sessions: SessionRegistry,
  ) {}

  async claim(request: PermissionRequest): Promise<ClaimOutcome> {
    const fact = this.factOf(request);
    if (fact === null) {
      return { kind: 'none' };
    }
    const claim = await this.claims.claim(request.id, fact);
    switch (claim.kind) {
      case 'claimed':
        return {
          kind: 'claimed',
          answerer: {
            workflowId: claim.workflowId,
            workflowName: claim.workflowName,
            runId: claim.runId,
            step: claim.step,
          },
          respondWithinMs: claim.respondWithinMs,
        };
      case 'conflict':
        return {
          kind: 'conflict',
          workflows: claim.workflows.map((workflow) => ({ ...workflow, runId: null, step: null })),
        };
      default:
        return { kind: 'none' };
    }
  }

  /** The request as the fact a trigger reads, under the key the claim and the bus share (D-12). */
  private factOf(request: PermissionRequest): TriggerFact | null {
    const live = this.sessions.find(request.sessionId);
    const interaction = request.interaction;
    if (live === null || interaction === null) {
      return null;
    }
    const session = factSubjectOf(live.session, live.conversation);
    const asked = interaction as unknown as Readonly<Record<string, unknown>>;
    const question = interaction.kind === 'question';
    return {
      on: question ? 'session.questionAsked' : 'session.planProposed',
      eventId: `answer:${request.id}`,
      userId: request.userId.value,
      depth: session.depth,
      data: question
        ? {
            session,
            requestId: request.id,
            questions: asked['questions'] ?? [],
            interaction: asked,
          }
        : { session, requestId: request.id, plan: asked['markdown'] ?? null, interaction: asked },
    };
  }
}
