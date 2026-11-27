import { DomainError } from '@domain/shared';

import type { TerminalStatus } from '../value-objects/terminal-status.value-object';

/**
 * The machine was asked to do something it does not do.
 *
 * A bug of ours and never of the caller's — no command names a status, the transitions follow the
 * PTY's own lifecycle and the connections watching it. `INTERNAL_ERROR`, like
 * `InvalidSessionTransitionError` before it: a `4xx` here would blame a client for a state machine
 * it cannot see.
 */
export class InvalidTerminalTransitionError extends DomainError {
  readonly code = 'INTERNAL_ERROR';
  readonly messageKey = 'terminal.error.invalidTransition';

  constructor(terminalId: string, from: TerminalStatus, to: TerminalStatus) {
    super(`terminal ${terminalId} cannot go from ${from} to ${to}`, { terminalId, from, to });
  }
}
