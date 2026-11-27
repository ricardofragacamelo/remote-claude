/** Public surface of the `terminal` application layer (plan 12). */
export { PTY_PORT } from './ports/pty.port';
export type { PtyExit, PtyHandle, PtyPort, PtySpawnOptions } from './ports/pty.port';
export { TERMINAL_ALLOWLIST_SOURCE } from './ports/terminal-allowlist.port';
export type { TerminalAllowlistSource } from './ports/terminal-allowlist.port';
export { TERMINAL_BROADCASTER } from './ports/terminal-broadcaster.port';
export type {
  TerminalBroadcastEvent,
  TerminalBroadcaster,
} from './ports/terminal-broadcaster.port';
export { SHELL_CATALOG } from './ports/shell-catalog.port';
export type { ShellCatalog } from './ports/shell-catalog.port';
export { TERMINAL_SETTINGS_REPOSITORY } from './ports/terminal-settings.repository';
export type { TerminalSettingsRepository } from './ports/terminal-settings.repository';
export { TERMINAL_MIRROR_PORT } from './ports/terminal-mirror.port';
export type { TerminalMirror, TerminalMirrorPort } from './ports/terminal-mirror.port';

export { TerminalRegistry } from './terminal-registry';
export type { LiveTerminal } from './terminal-registry';

export { OpenTerminalUseCase } from './open-terminal.use-case';
export type {
  OpenTerminalCollaborators,
  OpenTerminalCommand,
  OpenedTerminal,
  TerminalProfileResolver,
} from './open-terminal.use-case';

export { AttachTerminalUseCase } from './attach-terminal.use-case';
export type { AttachTerminalCommand, AttachedTerminal } from './attach-terminal.use-case';

export { WriteTerminalInputUseCase } from './write-terminal-input.use-case';
export type { WriteTerminalInputCommand } from './write-terminal-input.use-case';

export { ResizeTerminalUseCase } from './resize-terminal.use-case';
export type { ResizeTerminalCommand } from './resize-terminal.use-case';

export { CloseTerminalUseCase, CLOSE_TERMINAL_KILL_AFTER_MS } from './close-terminal.use-case';
export type { CloseTerminalCommand } from './close-terminal.use-case';

export { DetachTerminalUseCase } from './detach-terminal.use-case';
export type { DetachTerminalCommand } from './detach-terminal.use-case';

export { ListTerminalsUseCase } from './list-terminals.use-case';
export type { ListTerminalsQuery, ListedTerminals, StepUpWindow } from './list-terminals.use-case';

export { TerminalEnder, END_TERMINAL_KILL_AFTER_MS } from './terminal-ender';

export { TerminalFlowControl } from './terminal-flow-control';
export type { TerminalFlowSettings } from './terminal-flow-control';

export {
  ShutdownTerminalsUseCase,
  SHUTDOWN_TERMINAL_KILL_AFTER_MS,
} from './shutdown-terminals.use-case';

export { EndTerminalsForUserUseCase } from './end-terminals-for-user.use-case';

export { ReapTerminalsUseCase } from './reap-terminals.use-case';
export type { ReapedTerminals } from './reap-terminals.use-case';

export {
  ReadTerminalProfilesUseCase,
  ResolveTerminalProfileUseCase,
  SaveTerminalProfilesUseCase,
} from './terminal-profiles.use-cases';
export type { ResolvedShellProfile, TerminalProfilesView } from './terminal-profiles.use-cases';

export { TerminalTrail, TERMINAL_TRAIL_REPORTER } from './terminal-trail';
export type {
  TerminalCloseReason,
  TerminalClosing,
  TerminalConnection,
  TerminalTrailReporter,
  TerminalTrailWriter,
} from './terminal-trail';
