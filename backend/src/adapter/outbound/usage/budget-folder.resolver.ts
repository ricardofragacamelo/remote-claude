import type { ResolveWorkspaceUseCase } from '@application/workspace';
import type { BudgetFolderResolver } from '@application/usage';
import { UserId } from '@domain/auth';

/**
 * `usage` asking `workspace` whether a budget's folder is one the person may open (plan 16, B-24,
 * S-94): inside the allowlist, existing, as its canonical path — without recording a use, since a
 * budget opens nothing.
 */
export class BudgetFolderResolverAdapter implements BudgetFolderResolver {
  constructor(private readonly workspaces: ResolveWorkspaceUseCase) {}

  async resolve(userId: string, folder: string): Promise<string> {
    return (await this.workspaces.execute(folder, UserId.create(userId), { recordUse: false })).path
      .value;
  }
}
