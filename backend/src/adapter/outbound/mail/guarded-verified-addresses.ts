import type { VerifiedAddresses } from '@application/auth';
import type { UserId } from '@domain/auth';
import type { Logger } from '@shared/logging/logger';

/**
 * The recorder of verified addresses, on the authentication path (plan 37, B-04): a failure to keep
 * an address — the database hiccuping — is said at `warn` and never fails the request that carried
 * it. The user's mail goes to the last address kept until the next request records the new one.
 */
export class GuardedVerifiedAddresses implements VerifiedAddresses {
  constructor(
    private readonly inner: VerifiedAddresses,
    private readonly logger: Logger,
  ) {}

  async seen(userId: UserId, address: string, issuedAt: Date | null): Promise<void> {
    try {
      await this.inner.seen(userId, address, issuedAt);
    } catch (error) {
      this.logger.warn(
        { op: 'mail.address.record', layer: 'adapter', module: 'mail', err: error },
        'verified address not recorded',
      );
    }
  }
}
