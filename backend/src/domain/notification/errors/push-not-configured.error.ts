import { DomainError } from '@domain/shared';

/**
 * No push can go out from this server: the credential the configuration points at is missing or
 * unusable (plan 17, D-06).
 *
 * `503`, because the cause is the machine and not the request nor the device — the same class as
 * the MCP secret store's key file, and for the same reason the boot does not stop over it
 * (02 · D-20). Answered before anything else: no device is read, nothing is audited. The `Retry-After`
 * the catalogue puts on every `503` comes with it. The words name no provider.
 */
export class PushNotConfiguredError extends DomainError {
  readonly code = 'SERVICE_UNAVAILABLE';
  readonly messageKey = 'devices.error.pushNotConfigured';

  constructor() {
    super('no push credential is configured, so no test notification can be sent');
  }
}
