import { DomainError } from '@domain/shared';
import type { ShellProfileViolation } from '../services/shell-profiles';

/**
 * A shell profile failed validation — a custom profile whose executable path is not absolute, does
 * not exist or is not executable, a name that repeats, or a default that names no profile. Checked
 * both when the profile is saved and every time it is opened: what was valid on disk can stop being
 * so between the two (plan 12, D-13). Every offending field goes out in `details[]`.
 */
export class TerminalProfileInvalidError extends DomainError {
  readonly code = 'INVALID_INPUT';
  readonly messageKey = 'terminal.error.profileInvalid';

  readonly details: readonly ShellProfileViolation[];

  constructor(violations: readonly ShellProfileViolation[]) {
    super(
      `the shell profile is not valid: ${violations.map((v) => `${v.field}:${v.rule}`).join(', ')}`,
      {},
    );
    this.details = violations;
  }
}
