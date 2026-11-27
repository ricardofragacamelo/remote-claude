/**
 * Public surface of the `terminal` domain (plan 12).
 *
 * The errors landed here in F0, ahead of the entity and the policy that throw them (F1, B-06): the
 * error catalogue and its `messageKey`s are part of the contract F0 delivers, and `pnpm i18n:check`
 * reads a domain error's `messageKey` as proof the catalogue key is wanted.
 */
export { TerminalDisabledError } from './errors/terminal-disabled.error';
export { StepUpRequiredError } from './errors/step-up-required.error';
export { TerminalNotFoundError } from './errors/terminal-not-found.error';
export { TerminalLimitReachedError } from './errors/terminal-limit-reached.error';
export { TerminalLockedError } from './errors/terminal-locked.error';
export { TerminalWebOnlyError } from './errors/terminal-web-only.error';
export { TerminalUnknownProfileError } from './errors/terminal-unknown-profile.error';
export { TerminalProfileInvalidError } from './errors/terminal-profile-invalid.error';
export { TerminalSpawnFailedError } from './errors/terminal-spawn-failed.error';
export { InvalidTerminalIdError } from './errors/invalid-terminal-id.error';
export { InvalidTerminalTransitionError } from './errors/invalid-terminal-transition.error';
export { TerminalDimensionsInvalidError } from './errors/terminal-dimensions-invalid.error';

export { TerminalId } from './value-objects/terminal-id.value-object';
export {
  TERMINAL_STATUSES,
  canTransitionTerminal,
} from './value-objects/terminal-status.value-object';
export type { TerminalStatus } from './value-objects/terminal-status.value-object';

export { Terminal } from './entities/terminal.entity';
export type { TerminalExit, TerminalExitReason, TerminalOpening } from './entities/terminal.entity';

export {
  TERMINAL_COLS_CEILING,
  TERMINAL_ROWS_CEILING,
  assertTerminalCanOpen,
  assertValidTerminalDimensions,
  assertWithinTerminalLimits,
} from './services/terminal-policy';
export type { TerminalLimits, TerminalOpenCounts } from './services/terminal-policy';

export {
  DEFAULT_TERMINAL_SETTINGS,
  SHELL_PROFILE_LIMITS,
  composeShellProfiles,
  shellProfileViolations,
} from './services/shell-profiles';
export type {
  CustomShellProfile,
  ExecutableState,
  ShellProfile,
  ShellProfileRule,
  ShellProfileSource,
  ShellProfileViolation,
  TerminalSettings,
} from './services/shell-profiles';
