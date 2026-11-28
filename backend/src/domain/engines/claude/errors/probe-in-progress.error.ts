import { DomainError } from '@domain/shared';

/**
 * The active probe of this engine is already running (plan 18, D-14) — `409`.
 *
 * The probe is a real prompt that spends the quota of whoever owns the machine, so there is one at
 * a time: a second click while the first runs is a conflict with the state of the installation, not
 * a validation, and waiting for the first one is what resolves it.
 */
export class ProbeInProgressError extends DomainError {
  readonly code = 'CONFLICT';
  readonly messageKey = 'engines.claude.diagnostics.probeInProgress';

  constructor() {
    super('a probe of the engine is already running', {});
  }
}
