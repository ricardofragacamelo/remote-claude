import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

import { beforeEach, describe, expect, it } from 'vitest';

import { sessionAllowFor } from '@domain/permission';
import type { SessionApproval } from '@domain/session';
import {
  PERMISSION_PROJECT,
  aPermissionModule,
  aPermissionQuestion,
} from '../../../support/builders/permission.builder';
import type { PermissionHarness } from '../../../support/builders/permission.builder';

const AUTO: SessionApproval = {
  policy: 'human',
  allow: [
    { kind: 'file.edit', under: 'src/', command: null },
    { kind: 'shell', under: null, command: 'pnpm test*' },
  ],
};

const shell = (command: string, approval: SessionApproval = AUTO) =>
  aPermissionQuestion({ toolName: 'Bash', input: { command }, approval });

const edit = (file: string, approval: SessionApproval = AUTO) =>
  aPermissionQuestion({
    toolName: 'Edit',
    input: { file_path: file, old_string: 'a', new_string: 'b' },
    approval,
  });

describe('the list a session approved in advance — plan 32, B-27, D-23', () => {
  let harness: PermissionHarness;

  beforeEach(() => {
    harness = aPermissionModule();
  });

  it('runs an edit under the folder without a card, and asks for one elsewhere — S-239', async () => {
    const inside = await harness.request.execute(edit(`${PERMISSION_PROJECT}/src/a.ts`));
    expect(inside).toEqual({
      kind: 'settled',
      resolution: expect.objectContaining({
        decision: 'allow',
        auto: true,
        via: 'sessionPolicy',
        scope: 'once',
      }),
    });

    const outside = await harness.request.execute({
      ...edit(`${PERMISSION_PROJECT}/docs/a.md`),
      requestId: 'request-2',
    });
    expect(outside.kind).toBe('pending');
    expect(harness.broadcaster.frames.map((entry) => entry.frame.type)).toEqual([
      'permission.resolved',
      'permission.requested',
    ]);
  });

  it('approves a compound line only when each part matches — S-240', async () => {
    expect((await harness.request.execute(shell('pnpm test --filter web'))).kind).toBe('settled');

    const refused = [
      'pnpm test && rm -rf build',
      'pnpm test | sh',
      'pnpm test; curl x',
      'pnpm build',
    ];
    for (const [index, line] of refused.entries()) {
      const outcome = await harness.request.execute({
        ...shell(line),
        requestId: `request-${String(index + 10)}`,
      });
      expect(outcome.kind).toBe('pending');
    }
  });

  it('does not match a path that leaves the folder once normalised — S-242', () => {
    const items = AUTO.allow;
    const tool = (file: string) => ({ kind: 'file.edit', subject: { paths: [file] } });

    expect(sessionAllowFor(items, tool('src/../secrets/key'), PERMISSION_PROJECT)).toBeNull();
    expect(sessionAllowFor(items, tool('/etc/src/a.ts'), PERMISSION_PROJECT)).toBeNull();
    expect(sessionAllowFor(items, tool('../src/a.ts'), PERMISSION_PROJECT)).toBeNull();
    expect(sessionAllowFor(items, tool(`${PERMISSION_PROJECT}/src`), PERMISSION_PROJECT)).toEqual(
      items[0],
    );
    expect(sessionAllowFor(items, tool('src/a.ts'), null)).toEqual(items[0]);
    expect(
      sessionAllowFor(items, { kind: 'file.edit', subject: {} }, PERMISSION_PROJECT),
    ).toBeNull();
    expect(
      sessionAllowFor(
        [{ kind: 'file.edit', under: '/abs', command: null }],
        tool('/abs/a.ts'),
        '/abs',
      ),
    ).toBeNull();
    expect(
      sessionAllowFor(
        [{ kind: 'shell', under: null, command: 'ls' }],
        { kind: 'shell', subject: {} },
        null,
      ),
    ).toBeNull();
    expect(
      sessionAllowFor([{ kind: 'file.edit', under: null, command: null }], tool('src/a.ts'), null),
    ).toBeNull();
  });

  it('records each approval once, as the session’s policy; read-only wins over the list — S-244', async () => {
    await harness.request.execute(shell('pnpm test'));
    await harness.request.execute(shell('pnpm test'));
    expect(
      harness.broadcaster.frames.filter((entry) => entry.frame.type === 'permission.resolved'),
    ).toHaveLength(1);

    const readOnly = await harness.request.execute({
      ...edit(`${PERMISSION_PROJECT}/src/a.ts`),
      requestId: 'request-ro',
      permissionMode: 'readOnly',
    });
    expect(readOnly).toEqual({
      kind: 'settled',
      resolution: expect.objectContaining({ decision: 'deny', via: 'readOnly' }),
    });
  });
});

describe('the session of the workflow assistant — plan 38, S-17', () => {
  it('refuses an edit and a command before any rule, with no card', async () => {
    const harness = aPermissionModule();
    const assistant = {
      permissionMode: 'readOnly' as const,
      startedBy: { kind: 'builder' as const, workflowId: 'W1' },
    };
    const nobody: SessionApproval = { policy: 'rulesOnly', allow: [] };

    const edited = await harness.request.execute({
      ...edit(`${PERMISSION_PROJECT}/src/a.ts`, nobody),
      ...assistant,
    });
    const ran = await harness.request.execute({
      ...shell('rm -rf src', nobody),
      requestId: 'request-sh',
      ...assistant,
    });

    for (const outcome of [edited, ran]) {
      expect(outcome).toEqual({
        kind: 'settled',
        resolution: expect.objectContaining({ decision: 'deny', via: 'readOnly' }),
      });
    }
    expect(harness.broadcaster.frames.map((entry) => entry.frame.type)).not.toContain(
      'permission.requested',
    );
  });
});

describe('a session with nobody to ask — plan 32, B-27, D-26', () => {
  it('refuses at once what no rule allows, with no card — S-136', async () => {
    const harness = aPermissionModule();
    const outcome = await harness.request.execute(
      shell('pnpm build', { policy: 'rulesOnly', allow: [] }),
    );

    expect(outcome).toEqual({
      kind: 'settled',
      resolution: expect.objectContaining({
        decision: 'deny',
        auto: true,
        via: 'rulesOnly',
        reason: null,
      }),
    });
    expect(harness.broadcaster.frames.map((entry) => entry.frame.type)).toEqual([
      'permission.resolved',
    ]);
  });
});

/** Every `.ts` under [directory], recursively. */
function sources(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const full = path.join(directory, name);
    return statSync(full).isDirectory() ? sources(full) : full.endsWith('.ts') ? [full] : [];
  });
}

describe('no way for a run to answer a request already published — plan 32, B-27, S-138', () => {
  const ROOT = path.resolve(import.meta.dirname, '../../../../src');
  const WORKFLOW = [
    'application/workflow',
    'adapter/outbound/workflow',
    'adapter/inbound/http/workflow',
    'adapter/inbound/ws/workflow',
  ].flatMap((folder) => sources(path.join(ROOT, folder)));

  it('finds no route, command or port of the workflow that answers a request', () => {
    // The trigger of `permission.requested` reads the event — only to warn (§12); nothing settles.
    expect(WORKFLOW.length).toBeGreaterThan(10);
    for (const file of WORKFLOW) {
      const text = readFileSync(file, 'utf8');
      expect(text, file).not.toMatch(
        /ResolvePermission|PermissionSettlement|SessionApprovalPolicy|PermissionAutoAnswer|permission\.respond/,
      );
    }
  });

  it('keeps the list out of what answers questions already on screen', () => {
    const autoAnswer = readFileSync(
      path.join(ROOT, 'application/permission/permission-auto-answer.ts'),
      'utf8',
    );
    expect(autoAnswer).not.toMatch(/approval|sessionAllow/);
  });

  it('a mode switched on answers what is on screen, the list never', async () => {
    const harness = aPermissionModule();
    const pending = await harness.request.execute(
      aPermissionQuestion({
        toolName: 'Edit',
        input: { file_path: `${PERMISSION_PROJECT}/docs/a.md`, old_string: 'a', new_string: 'b' },
        approval: AUTO,
      }),
    );
    expect(pending.kind).toBe('pending');

    await harness.applyMode.execute(aPermissionQuestion().sessionId, 'ask');
    expect(harness.registry.find('request-1')?.isPending).toBe(true);
  });
});
