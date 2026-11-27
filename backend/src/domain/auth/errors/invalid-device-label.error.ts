import { DomainError } from '@domain/shared';

/** Why a label was refused — the one rule it broke, for `details[]`. */
export type DeviceLabelViolation = 'empty' | 'tooLong' | 'controlCharacter';

/**
 * A label the owner may not give a device: empty once trimmed, longer than the ceiling, or carrying
 * a control character (plan 17, D-03).
 *
 * The edge refuses the same things first; this is the rule itself, so a label that reached the
 * entity by any other road is refused all the same. The message key is the generic one of a bad
 * input — the field and the rule travel in `details`, as every other `INVALID_INPUT` does.
 */
export class InvalidDeviceLabelError extends DomainError {
  readonly code = 'INVALID_INPUT';
  readonly messageKey = 'common.error.invalidInput';

  readonly details: readonly { readonly field: string; readonly rule: DeviceLabelViolation }[];

  constructor(readonly violation: DeviceLabelViolation) {
    super(`the device label is not valid: ${violation}`);
    this.details = [{ field: 'label', rule: violation }];
  }
}
