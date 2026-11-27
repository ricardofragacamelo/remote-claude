import { DomainError } from '@domain/shared';

/**
 * `cols` or `rows` past the ceiling the wire schema cannot itself express (plan 12, D-06): the
 * contract's generator has no `maximum` keyword, only `minimum` — the floor is refused at the
 * schema, the ceiling here.
 */
export class TerminalDimensionsInvalidError extends DomainError {
  readonly code = 'INVALID_INPUT';
  readonly messageKey = 'terminal.error.dimensionsInvalid';

  constructor(
    readonly cols: number,
    readonly rows: number,
  ) {
    super(`${String(cols)}x${String(rows)} is outside what a terminal may be sized to`, {});
  }
}
