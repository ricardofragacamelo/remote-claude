import { DomainError } from '@domain/shared';

/**
 * The caller is signed in and is not an operator of this installation (plan 18, D-02) — `403`.
 *
 * A line of the backend's log carries any user's truncated prompt and tool input, so reading one —
 * a page, the facets, a trace, an export, the live follow — changing the backend's level, and the
 * active probe of an engine are for whoever operates the installation. Who that is comes from the
 * local configuration (`RC_OPERATOR_SUBS`), never from a claim of the identity provider, and
 * insisting does not change it: `403`, not `401`.
 */
export class OperatorRequiredError extends DomainError {
  readonly code = 'FORBIDDEN';
  readonly messageKey = 'diagnostics.error.operatorRequired';

  constructor() {
    super('only an operator of this installation may do this', {});
  }
}
