import { describe, expect, it } from 'vitest';

import { UserId } from '@domain/auth';
import type { WorkspaceAllowlistReloaded } from '@application/shared';
import type { EndTerminalsForUserUseCase } from '@application/terminal';
import { TerminalAllowlistReloadListener } from '@adapter/outbound/terminal/terminal-allowlist-reload.listener';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';

function aChange(overrides: Partial<WorkspaceAllowlistReloaded> = {}): WorkspaceAllowlistReloaded {
  return {
    added: [],
    removed: [],
    terminalUsersAdded: [],
    terminalUsersRemoved: [],
    ...overrides,
  };
}

describe('TerminalAllowlistReloadListener — plan 12, D-08, B-11, S-06', () => {
  it('ends the terminals of every user the reload revoked', () => {
    const ended: string[] = [];
    const endForUser = {
      execute: (userId: UserId) => {
        ended.push(userId.value);
        return 1;
      },
    } as unknown as EndTerminalsForUserUseCase;
    const log = new RecordingLogger();
    const listener = new TerminalAllowlistReloadListener(endForUser, log.logger);

    listener.revalidate(aChange({ terminalUsersRemoved: ['auth|a', 'auth|b'] }));

    expect(ended).toEqual(['auth|a', 'auth|b']);
    expect(log.withOp('terminal.reload')).toEqual([
      expect.objectContaining({ level: 'info', ended: 1 }),
      expect.objectContaining({ level: 'info', ended: 1 }),
    ]);
  });

  it('does nothing for a user merely added — S-07', () => {
    const endForUser = {
      execute: () => {
        throw new Error('must not be called');
      },
    } as unknown as EndTerminalsForUserUseCase;
    const listener = new TerminalAllowlistReloadListener(endForUser, new RecordingLogger().logger);

    expect(() => listener.revalidate(aChange({ terminalUsersAdded: ['auth|a'] }))).not.toThrow();
  });

  it('stays quiet when a revoked user had no terminal open', () => {
    const endForUser = { execute: () => 0 } as unknown as EndTerminalsForUserUseCase;
    const log = new RecordingLogger();

    new TerminalAllowlistReloadListener(endForUser, log.logger).revalidate(
      aChange({ terminalUsersRemoved: ['auth|a'] }),
    );

    expect(log.withOp('terminal.reload')).toEqual([]);
  });

  it('does nothing when nobody was revoked', () => {
    const endForUser = {
      execute: () => {
        throw new Error('must not be called');
      },
    } as unknown as EndTerminalsForUserUseCase;

    expect(() =>
      new TerminalAllowlistReloadListener(endForUser, new RecordingLogger().logger).revalidate(
        aChange(),
      ),
    ).not.toThrow();
  });
});
