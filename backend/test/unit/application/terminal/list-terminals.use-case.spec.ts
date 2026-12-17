import { describe, expect, it } from 'vitest';

import { UserId } from '@domain/auth';
import { WorkspaceNotAllowedError } from '@domain/workspace';
import { ListTerminalsUseCase, TerminalRegistry } from '@application/terminal';
import { ResolveWorkspaceUseCase } from '@application/workspace';
import { FakePtyHandle } from '../../../support/fakes/fake-pty';
import { FakeTerminalAllowlist } from '../../../support/fakes/fake-terminal-allowlist';
import { FakeTerminalMirror } from '../../../support/fakes/fake-terminal-mirror';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import { InMemoryWorkspaceUsageRepository } from '../../../support/fakes/in-memory-workspace-usage.repository';
import { StubDirectoryProbe } from '../../../support/fakes/stub-directory.probe';
import { aWorkspace, anAllowlist } from '../../../support/builders/workspace.builder';
import { aTerminal, TERMINAL_ID } from '../../../support/builders/terminal.builder';

const NOW = new Date('2026-11-20T12:00:00.000Z');
const OWNER = UserId.create('auth|owner');
const OTHER = UserId.create('auth|other');
const LIMITS = { maxPerUser: 5, maxConcurrent: 20 };
const WINDOW_MS = 5 * 60_000;

function setUp() {
  const allowlist = new FakeTerminalAllowlist();
  const workspace = aWorkspace({ root: '/srv/projects', users: [OWNER.value, OTHER.value] });
  const directories = StubDirectoryProbe.directories('/srv/projects/app', '/srv/projects/other');
  const workspaces = new ResolveWorkspaceUseCase(
    { current: () => anAllowlist([workspace]) },
    directories,
    new InMemoryWorkspaceUsageRepository(),
    new FixedClock(NOW),
  );
  const registry = new TerminalRegistry(LIMITS);
  const terminal = { stepUpWindowMs: WINDOW_MS };
  const useCase = new ListTerminalsUseCase(allowlist, workspaces, registry, LIMITS, terminal);

  return { allowlist, registry, useCase, terminal };
}

describe('ListTerminalsUseCase — plan 12, S-79, F1 · B-10', () => {
  it("lists only the caller's own live terminals in that exact folder", async () => {
    const { registry, useCase } = setUp();
    const mine = aTerminal({ id: TERMINAL_ID, ownerId: OWNER.value, folder: '/srv/projects/app' });
    const othersId = '01J0TRM789ABCDEFGHJKMNPQRT';
    const theirs = aTerminal({ id: othersId, ownerId: OTHER.value, folder: '/srv/projects/app' });
    registry.add(
      { terminal: mine, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OWNER,
    );
    registry.add(
      { terminal: theirs, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OTHER,
    );

    const result = await useCase.execute({
      userId: OWNER,
      folder: '/srv/projects/app',
      authTime: NOW,
    });

    expect(result.terminals).toEqual([mine]);
  });

  it('excludes a terminal in a different folder of the same root', async () => {
    const { registry, useCase } = setUp();
    const elsewhereId = '01J0TRM789ABCDEFGHJKMNPQRT';
    const elsewhere = aTerminal({
      id: elsewhereId,
      ownerId: OWNER.value,
      folder: '/srv/projects/other',
    });
    registry.add(
      { terminal: elsewhere, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OWNER,
    );

    const result = await useCase.execute({
      userId: OWNER,
      folder: '/srv/projects/app',
      authTime: NOW,
    });

    expect(result.terminals).toEqual([]);
  });

  it('excludes a terminal that already exited — gone for GET /terminals too', async () => {
    const { registry, useCase } = setUp();
    const terminal = aTerminal({ ownerId: OWNER.value, folder: '/srv/projects/app' });
    registry.add(
      { terminal, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OWNER,
    );
    terminal.exitWith({ code: 0, signal: null, reason: 'processExited' });

    const result = await useCase.execute({
      userId: OWNER,
      folder: '/srv/projects/app',
      authTime: NOW,
    });

    expect(result.terminals).toEqual([]);
  });

  it('reports enabled from the allowlist', async () => {
    const { allowlist, useCase } = setUp();
    allowlist.deny(OWNER.value);

    const result = await useCase.execute({
      userId: OWNER,
      folder: '/srv/projects/app',
      authTime: NOW,
    });

    expect(result.enabled).toBe(false);
  });

  it("computes satisfiedUntil from this request's own auth_time and the step-up window", async () => {
    const { useCase } = setUp();

    const result = await useCase.execute({
      userId: OWNER,
      folder: '/srv/projects/app',
      authTime: NOW,
    });

    expect(result.stepUp.satisfiedUntil).toEqual(new Date(NOW.getTime() + WINDOW_MS));
  });

  it('reports satisfiedUntil null when the token carries no auth_time at all', async () => {
    const { useCase } = setUp();

    const result = await useCase.execute({
      userId: OWNER,
      folder: '/srv/projects/app',
      authTime: null,
    });

    expect(result.stepUp.satisfiedUntil).toBeNull();
  });

  it('reports the configured limits as-is', async () => {
    const { useCase } = setUp();

    const result = await useCase.execute({
      userId: OWNER,
      folder: '/srv/projects/app',
      authTime: NOW,
    });

    expect(result.limits).toEqual(LIMITS);
  });

  it('refuses a folder outside every root, the same as opening one would', async () => {
    const { useCase } = setUp();

    await expect(useCase.execute({ userId: OWNER, folder: '/etc', authTime: NOW })).rejects.toThrow(
      WorkspaceNotAllowedError,
    );
  });

  it('reads the step-up window in force on every listing — ADR-033', async () => {
    const { useCase, terminal } = setUp();
    const query = { userId: OWNER, folder: '/srv/projects/app', authTime: NOW };
    const before = await useCase.execute(query);

    terminal.stepUpWindowMs = 2 * WINDOW_MS;
    const after = await useCase.execute(query);

    expect(before.stepUp.satisfiedUntil).toEqual(new Date(NOW.getTime() + WINDOW_MS));
    expect(after.stepUp.satisfiedUntil).toEqual(new Date(NOW.getTime() + 2 * WINDOW_MS));
  });
});
