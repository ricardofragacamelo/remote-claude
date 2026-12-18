import type { VerifiedAddresses } from '@application/auth';
import type { UserId } from '@domain/auth';
import type { Clock } from '@domain/shared';
import type { UserAddressBook } from './ports/user-address-book.port';

/** What this process last knew of a user's address: the address, and the token time that said it. */
interface Known {
  readonly address: string;
  readonly at: number;
}

/**
 * Keeps each user's verified address (plan 37, B-04) — writing **only when it changes**.
 *
 * Every authenticated request passes through here, so the answer is in memory: the same address
 * again is nothing (S-06); a token older than the one already known is nothing — another tab still
 * holding yesterday's token does not flip the address back (S-08). A change, or the first sight of a
 * user since the boot, goes to the book, which keeps the address of the most recent `iat` even when
 * two requests race (S-08). An address the book refused as stale is not remembered, so the next
 * request asks again.
 */
export class VerifiedAddressRecorder implements VerifiedAddresses {
  private readonly known = new Map<string, Known>();

  constructor(
    private readonly book: UserAddressBook,
    private readonly clock: Clock,
  ) {}

  async seen(userId: UserId, address: string, issuedAt: Date | null): Promise<void> {
    const at = (issuedAt ?? this.clock.now()).getTime();
    const known = this.known.get(userId.value);
    if (known !== undefined && (known.address === address || at < known.at)) {
      return;
    }
    const recording = await this.book.record(userId.value, address, new Date(at));
    if (recording !== 'stale') {
      this.known.set(userId.value, { address, at });
    }
  }
}
