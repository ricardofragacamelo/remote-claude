import type { ResolveWorkspaceUseCase } from '@application/workspace';
import type { WorkflowWorkspaces } from '@application/workflow';
import { UserId } from '@domain/auth';
import { DomainError } from '@domain/shared';

/**
 * `workflow` asking `workspace` whether a folder of a workflow is one the person may open (plan 32,
 * S-37): inside the allowlist and existing — without recording a use, since checking opens nothing.
 */
export class WorkspaceModuleWorkflowWorkspaces implements WorkflowWorkspaces {
  constructor(private readonly workspaces: ResolveWorkspaceUseCase) {}

  async allowed(folder: string, userId: string): Promise<boolean> {
    try {
      await this.workspaces.execute(folder, UserId.create(userId), { recordUse: false });
      return true;
    } catch (error) {
      if (error instanceof DomainError) {
        return false;
      }
      throw error;
    }
  }
}
