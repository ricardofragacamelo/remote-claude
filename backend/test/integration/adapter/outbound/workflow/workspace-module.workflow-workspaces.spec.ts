import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { NodeWorkspaceDirectoryProbe } from '@adapter/outbound/filesystem/node-workspace-directory.probe';
import { WorkspaceModuleWorkflowWorkspaces } from '@adapter/outbound/workflow/workspace-module.workflow-workspaces';
import { ResolveWorkspaceUseCase } from '@application/workspace';
import type { ResolveWorkspaceUseCase as Resolver } from '@application/workspace';
import { anAllowlist, aWorkspace, OWNER } from '../../../../support/builders/workspace.builder';
import { FixedClock } from '../../../../support/fakes/fixed-clock';
import { InMemoryWorkspaceUsageRepository } from '../../../../support/fakes/in-memory-workspace-usage.repository';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';

const root = mkdtempSync(path.join(tmpdir(), 'rc-workflow-ws-'));
const allowedRoot = path.join(root, 'projects');
mkdirSync(path.join(allowedRoot, 'app'), { recursive: true });
mkdirSync(path.join(root, 'elsewhere'), { recursive: true });

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

function workspaces(): WorkspaceModuleWorkflowWorkspaces {
  const usage = new InMemoryWorkspaceUsageRepository();
  const resolve = new ResolveWorkspaceUseCase(
    { current: () => anAllowlist([aWorkspace({ root: allowedRoot })]) },
    new NodeWorkspaceDirectoryProbe(new RecordingLogger().logger),
    usage,
    new FixedClock(new Date('2026-12-07T10:00:00.000Z')),
  );
  return new WorkspaceModuleWorkflowWorkspaces(resolve);
}

describe('the folders of a workflow, asked of the real allowlist — plan 32, S-37', () => {
  it('lets a folder inside an allowed root, and refuses one outside it or missing', async () => {
    const port = workspaces();

    expect(await port.allowed(path.join(allowedRoot, 'app'), OWNER)).toBe(true);
    expect(await port.allowed(path.join(root, 'elsewhere'), OWNER)).toBe(false);
    expect(await port.allowed(path.join(allowedRoot, 'missing'), OWNER)).toBe(false);
    expect(await port.allowed(path.join(allowedRoot, 'app'), 'auth|stranger')).toBe(false);
  });

  it('lets a failure that is not a refusal through', async () => {
    const failing = {
      execute: () => Promise.reject(new Error('disk on fire')),
    } as unknown as Resolver;

    await expect(
      new WorkspaceModuleWorkflowWorkspaces(failing).allowed('/x', OWNER),
    ).rejects.toThrow('disk on fire');
  });
});
