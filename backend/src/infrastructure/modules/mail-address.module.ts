import { Module } from '@nestjs/common';

import type { UserAddressBook } from '@application/mail';
import { USER_ADDRESS_BOOK, VerifiedAddressRecorder } from '@application/mail';
import { VERIFIED_ADDRESSES } from '@application/auth';
import { CLOCK } from '@application/shared';
import type { Clock } from '@domain/shared';
import { GuardedVerifiedAddresses } from '@adapter/outbound/mail/guarded-verified-addresses';
import { DrizzleUserAddressBook } from '@adapter/outbound/persistence/mail/drizzle-user-address-book';
import { LOGGER, type Logger } from '@shared/logging/logger';

/**
 * The book of verified addresses (plan 37, B-04) — the part of `mail` that `auth` needs, apart.
 *
 * The arrow is `mail → auth` (docs/architecture/backend/03-modules.md#mail): `auth` declares the
 * port `VerifiedAddresses`, and this module implements it over the book. It imports nothing of
 * `auth`, so `AuthModule` can import it, and `MailModule` — which needs `auth` for its guard — can
 * import both without a cycle. One recorder per process: its memory is what makes "write only when it
 * changes" hold.
 */
@Module({
  providers: [
    { provide: USER_ADDRESS_BOOK, useClass: DrizzleUserAddressBook },
    {
      provide: VERIFIED_ADDRESSES,
      inject: [USER_ADDRESS_BOOK, CLOCK, LOGGER],
      useFactory: (book: UserAddressBook, clock: Clock, logger: Logger) =>
        new GuardedVerifiedAddresses(new VerifiedAddressRecorder(book, clock), logger),
    },
  ],
  exports: [USER_ADDRESS_BOOK, VERIFIED_ADDRESSES],
})
export class MailAddressModule {}
