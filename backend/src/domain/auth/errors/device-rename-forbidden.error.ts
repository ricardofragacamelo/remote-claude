import { DomainError } from '@domain/shared';

/**
 * A device tried to rename a device (plan 17, D-03).
 *
 * The label is the owner's, given from the browser. The list where a person recognises a phone must
 * not be editable by the phone — the same reason a device may not approve one. The generic message
 * of a forbidden action says it; there is nothing more the person holding the phone can do about it.
 */
export class DeviceRenameForbiddenError extends DomainError {
  readonly code = 'FORBIDDEN';
  readonly messageKey = 'common.error.forbidden';

  constructor(readonly installId: string) {
    super(`device ${installId} may not rename a device`);
  }
}
