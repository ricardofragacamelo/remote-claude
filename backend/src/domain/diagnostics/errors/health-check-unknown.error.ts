import { DomainError } from '@domain/shared';

/**
 * "Check only this one" named a check this installation does not have (plan 18, B-28) — `400`.
 *
 * The ids are stable and listed in every report, so an unknown one is a client that built it wrong,
 * not a state of the installation: nothing runs.
 */
export class HealthCheckUnknownError extends DomainError {
  readonly code = 'INVALID_INPUT';
  readonly messageKey = 'common.error.invalidInput';

  constructor(readonly checks: readonly string[]) {
    super(`no check of the installation is called ${checks.join(', ')}`, {
      checks: checks.join(','),
    });
  }
}
