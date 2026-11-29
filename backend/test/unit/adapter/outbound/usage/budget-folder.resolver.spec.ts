import { describe, expect, it, vi } from 'vitest';

import { BudgetFolderResolverAdapter } from '@adapter/outbound/usage/budget-folder.resolver';
import type { ResolveWorkspaceUseCase } from '@application/workspace';
import { UserId } from '@domain/auth';
import { WorkspaceNotAllowedError } from '@domain/workspace';
import { WorkspacePath } from '@domain/workspace';

/** `usage` asking `workspace` for the canonical folder of a budget (plan 16, B-24, S-94). */
describe('BudgetFolderResolverAdapter — plan 16, B-24', () => {
  it('answers the canonical path of the folder, recording no use of it — S-94', async () => {
    const execute = vi.fn().mockResolvedValue({ path: WorkspacePath.create('/srv/app') });
    const resolver = new BudgetFolderResolverAdapter({
      execute,
    } as unknown as ResolveWorkspaceUseCase);

    expect(await resolver.resolve('auth|alice', '/srv/app/../app')).toBe('/srv/app');
    expect(execute).toHaveBeenCalledWith('/srv/app/../app', UserId.create('auth|alice'), {
      recordUse: false,
    });
  });

  it('lets the refusal of the workspace through — S-94', async () => {
    const refusal = new WorkspaceNotAllowedError('/etc');
    const resolver = new BudgetFolderResolverAdapter({
      execute: vi.fn().mockRejectedValue(refusal),
    } as unknown as ResolveWorkspaceUseCase);

    await expect(resolver.resolve('auth|alice', '/etc')).rejects.toBe(refusal);
  });
});
