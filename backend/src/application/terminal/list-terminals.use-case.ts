import type { UserId } from '@domain/auth';
import type { Terminal, TerminalLimits } from '@domain/terminal';
import type { ResolveWorkspaceUseCase } from '@application/workspace';
import type { TerminalAllowlistSource } from './ports/terminal-allowlist.port';
import type { TerminalRegistry } from './terminal-registry';

/** What `GET /terminals?folder=` is asked. */
export interface ListTerminalsQuery {
  readonly userId: UserId;
  readonly folder: string;

  /** The `auth_time` of **this request's own token** — HTTP has no connection to cache it on. */
  readonly authTime: Date | null;
}

/** When this caller's credential stops counting as recently authenticated, or never did. */
export interface StepUpWindow {
  readonly satisfiedUntil: Date | null;
}

/** What `GET /terminals` answers. */
export interface ListedTerminals {
  readonly terminals: readonly Terminal[];
  readonly enabled: boolean;
  readonly stepUp: StepUpWindow;
  readonly limits: TerminalLimits;
}

/**
 * The caller's own live terminals in one folder, and what they would need to open one there —
 * what the panel asks before `terminal.attach`, or before putting up a reauthentication prompt
 * (plan 12, F1 · B-10).
 *
 * No step-up guard here, on purpose: this route only **reports**, it never spawns or reattaches a
 * shell — a caller with a stale credential still learns that it is stale, which is the one thing
 * that lets the client ask for a fresh one before the real attempt fails.
 */
export class ListTerminalsUseCase {
  constructor(
    private readonly allowlist: TerminalAllowlistSource,
    private readonly workspaces: ResolveWorkspaceUseCase,
    private readonly registry: TerminalRegistry,
    private readonly limits: TerminalLimits,
    /** The terminal's configuration in force — the step-up window changes on the settings screen. */
    private readonly terminal: { readonly stepUpWindowMs: number },
  ) {}

  /**
   * @throws {import('@domain/workspace').WorkspaceNotAllowedError} path outside every root
   * @throws {import('@domain/workspace').WorkspaceForbiddenError} path outside this user's own roots
   * @throws {import('@domain/workspace').WorkspaceNotFoundError} nothing at that path
   * @throws {import('@domain/workspace').WorkspaceNotADirectoryError} it is a file
   */
  async execute(query: ListTerminalsQuery): Promise<ListedTerminals> {
    const resolved = await this.workspaces.execute(query.folder, query.userId);

    const terminals = this.registry
      .all()
      .filter(
        (entry) =>
          entry.terminal.isOwnedBy(query.userId) &&
          entry.terminal.folder.equals(resolved.path) &&
          !entry.terminal.isExited,
      )
      .map((entry) => entry.terminal);

    return {
      terminals,
      enabled: this.allowlist.allowsTerminal(query.userId.value),
      stepUp: { satisfiedUntil: satisfiedUntil(query.authTime, this.terminal.stepUpWindowMs) },
      limits: this.limits,
    };
  }
}

function satisfiedUntil(authTime: Date | null, windowMs: number): Date | null {
  return authTime === null ? null : new Date(authTime.getTime() + windowMs);
}
