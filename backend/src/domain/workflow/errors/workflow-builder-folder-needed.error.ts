import { DomainError } from '@domain/shared';

/**
 * A run that opened no session has no folder to diagnose it in (plan 41, D-18, S-100): `422` — the
 * person chooses one, as in every other conversation.
 */
export class WorkflowBuilderFolderNeededError extends DomainError {
  readonly code = 'WORKFLOW_BUILDER_FOLDER_NEEDED';
  readonly messageKey = 'workflow.error.builderFolderNeeded';

  constructor(readonly runId: string) {
    super(`run ${runId} used no folder`, {});
  }
}
