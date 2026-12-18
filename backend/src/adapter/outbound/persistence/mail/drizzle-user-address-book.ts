import { Inject, Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';

import type { AddressRecording, UserAddress, UserAddressBook } from '@application/mail';
import { addressDigest } from '@domain/mail';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { userMailAddresses } from '@infra/database/schema';
import { runLogged } from '../query-logging';

type Row = typeof userMailAddresses.$inferSelect;

function addressOf(row: Row): UserAddress {
  return {
    address: row.address,
    verifiedBy: 'identity-provider',
    firstSeenAt: row.firstSeenAt,
    lastSeenAt: row.lastSeenAt,
    lastTestAt: row.lastTestAt,
  };
}

/**
 * `user_mail_addresses`, in PostgreSQL (plan 37, B-04): one address per user, the one of the token
 * with the most recent `iat`.
 *
 * One statement per recording: the upsert writes only when the token is not older than the one that
 * wrote the row — two requests racing with different addresses end with the newer one, whatever order
 * they arrive in (S-08). `first_seen_at` moves only when the address changes. The log says the user
 * and a digest of the address, never the address (S-09).
 */
@Injectable()
export class DrizzleUserAddressBook implements UserAddressBook {
  constructor(@Inject(PERSISTENCE_CONTEXT) private readonly context: PersistenceContext) {}

  async record(userId: string, address: string, at: Date): Promise<AddressRecording> {
    const table = userMailAddresses;
    const rows = await runLogged(
      this.context.logger,
      'userMailAddresses.record',
      this.context.db
        .insert(table)
        .values({ userId, address, firstSeenAt: at, lastSeenAt: at })
        .onConflictDoUpdate({
          target: table.userId,
          set: {
            address,
            lastSeenAt: at,
            firstSeenAt: sql`CASE WHEN ${table.address} = ${address} THEN ${table.firstSeenAt} ELSE ${at} END`,
          },
          setWhere: sql`${table.lastSeenAt} <= ${at}`,
        })
        .returning({ address: table.address }),
    );
    const recording: AddressRecording = rows.length === 0 ? 'stale' : 'recorded';
    this.context.logger.debug(
      {
        op: 'mail.address.record',
        layer: 'adapter',
        module: 'mail',
        userId,
        address: addressDigest(address),
        recording,
      },
      'verified address recorded',
    );
    return recording;
  }

  async current(userId: string): Promise<UserAddress | null> {
    const rows = await runLogged(
      this.context.logger,
      'userMailAddresses.current',
      this.context.db.select().from(userMailAddresses).where(eq(userMailAddresses.userId, userId)),
    );
    const row = rows[0];
    return row === undefined ? null : addressOf(row);
  }

  async tested(userId: string, at: Date): Promise<void> {
    await runLogged(
      this.context.logger,
      'userMailAddresses.tested',
      this.context.db
        .update(userMailAddresses)
        .set({ lastTestAt: at })
        .where(eq(userMailAddresses.userId, userId)),
    );
  }
}
