import type { ClaimOutcome, QuestionResponder, SessionModeSetter } from '@application/permission';
import type { UserId } from '@domain/auth';
import type { PermissionRequest, WorkflowAnswerer } from '@domain/permission';
import type { PermissionMode, SessionId } from '@domain/session';

/** The workflow a test's responder answers as, unless it says another. */
export const ANSWERER: WorkflowAnswerer = {
  workflowId: 'workflow-1',
  workflowName: 'deps',
  runId: 'run-1',
  step: 'answer',
};

/**
 * A responder a test scripts (plan 35): what it says of the next request, and what it was asked —
 * the whole request, so a test can read its owner and kind.
 */
export class FakeQuestionResponder implements QuestionResponder {
  readonly asked: PermissionRequest[] = [];
  private next: () => Promise<ClaimOutcome> = () => Promise.resolve({ kind: 'none' });

  claims(answerer: WorkflowAnswerer = ANSWERER, respondWithinMs = 180_000): void {
    this.next = () => Promise.resolve({ kind: 'claimed', answerer, respondWithinMs });
  }

  conflicts(workflows: readonly WorkflowAnswerer[]): void {
    this.next = () => Promise.resolve({ kind: 'conflict', workflows });
  }

  refuses(reason: string): void {
    this.next = () => Promise.resolve({ kind: 'refused', reason });
  }

  fails(error: Error): void {
    this.next = () => Promise.reject(error);
  }

  /** Never answers: the ceiling decides. */
  hangs(): void {
    this.next = () => new Promise<ClaimOutcome>(() => undefined);
  }

  claim(request: PermissionRequest): Promise<ClaimOutcome> {
    this.asked.push(request);
    return this.next();
  }
}

/** The modes a test's sessions were put in, in order. */
export class RecordingModeSetter implements SessionModeSetter {
  readonly set_: { sessionId: string; mode: PermissionMode; userId: string }[] = [];

  set(sessionId: SessionId, mode: PermissionMode, userId: UserId): Promise<void> {
    this.set_.push({ sessionId: sessionId.value, mode, userId: userId.value });
    return Promise.resolve();
  }
}
