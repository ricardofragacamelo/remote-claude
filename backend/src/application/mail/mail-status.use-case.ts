import type { UserId } from '@domain/auth';
import type { MailSender } from './ports/mail-sender.port';
import type { UserAddressBook } from './ports/user-address-book.port';

/** `GET /mail/status` (plan 37, B-07): whether mail leaves this server, and where the caller's goes. */
export interface MailStatus {
  readonly configured: boolean;
  /** The caller's own address — never anybody else's (S-36) —, `null` before one was seen (S-10). */
  readonly address: string | null;
  readonly lastTestAt: Date | null;
}

/** Reads the state of the caller's mail. */
export class GetMailStatusUseCase {
  constructor(
    private readonly sender: MailSender,
    private readonly book: UserAddressBook,
  ) {}

  async execute(userId: UserId): Promise<MailStatus> {
    const current = await this.book.current(userId.value);
    return {
      configured: this.sender.configured,
      address: current?.address ?? null,
      lastTestAt: current?.lastTestAt ?? null,
    };
  }
}
