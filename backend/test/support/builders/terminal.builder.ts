import { UserId } from '@domain/auth';
import { Terminal, TerminalId } from '@domain/terminal';
import { WorkspacePath } from '@domain/workspace';

/** The id most terminal tests use. A real ULID, because the value object insists on one. */
export const TERMINAL_ID = '01J0TRM789ABCDEFGHJKMNPQRS';

/** The instant terminal tests open at by default. */
export const STARTED_AT = new Date('2026-11-20T12:00:00.000Z');

/** A live terminal with sensible defaults, so a test states only what it cares about. */
export function aTerminal(
  overrides: {
    id?: string;
    ownerId?: string;
    folder?: string;
    profile?: string;
    shell?: string;
    cols?: number;
    rows?: number;
    startedAt?: Date;
  } = {},
): Terminal {
  return Terminal.open({
    id: TerminalId.create(overrides.id ?? TERMINAL_ID),
    ownerId: UserId.create(overrides.ownerId ?? 'auth|owner'),
    folder: WorkspacePath.create(overrides.folder ?? '/srv/projects/app'),
    profile: overrides.profile ?? 'zsh',
    shell: overrides.shell ?? '/bin/zsh',
    cols: overrides.cols ?? 80,
    rows: overrides.rows ?? 24,
    startedAt: overrides.startedAt ?? STARTED_AT,
  });
}
