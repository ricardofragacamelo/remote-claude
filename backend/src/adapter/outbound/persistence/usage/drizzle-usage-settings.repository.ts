import { Inject, Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';

import type {
  ManualRate,
  TimeZoneCatalog,
  UsageSettings,
  UsageSettingsRepository,
} from '@application/usage';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { usageSettings } from '@infra/database/schema';
import { describedBy, runLogged } from '../query-logging';

type SettingsRow = typeof usageSettings.$inferSelect;

/** A rate as the column keeps it: `numeric(20,6)` answers trailing zeros, which the screen does not show. */
function trimmed(value: string): string {
  return value.includes('.') ? value.replace(/0+$/, '').replace(/\.$/, '') : value;
}

function settingsOf(row: SettingsRow | undefined): UsageSettings {
  if (row === undefined) {
    return { timeZone: null, rate: null };
  }

  const rate: ManualRate | null =
    row.rateCurrency === null || row.rateValue === null || row.rateInformedOn === null
      ? null
      : {
          currency: row.rateCurrency,
          value: trimmed(row.rateValue),
          informedOn: row.rateInformedOn,
        };

  return { timeZone: row.timeZone, rate };
}

/** `usage_settings`, in PostgreSQL — one row per user, written whole (plan 16, B-13). */
@Injectable()
export class DrizzleUsageSettingsRepository implements UsageSettingsRepository, TimeZoneCatalog {
  constructor(@Inject(PERSISTENCE_CONTEXT) private readonly context: PersistenceContext) {}

  async read(userId: string): Promise<UsageSettings> {
    const rows = await runLogged(
      this.context.logger,
      'usageSettings.read',
      this.context.db.select().from(usageSettings).where(eq(usageSettings.userId, userId)).limit(1),
    );
    return settingsOf(rows[0]);
  }

  async save(
    userId: string,
    settings: { readonly timeZone: string; readonly rate: ManualRate | null },
  ): Promise<UsageSettings> {
    const now = this.context.clock.now();
    const values = {
      timeZone: settings.timeZone,
      rateCurrency: settings.rate?.currency ?? null,
      rateValue: settings.rate?.value ?? null,
      rateInformedOn: settings.rate?.informedOn ?? null,
      updatedAt: now,
    };

    const rows = await runLogged(
      this.context.logger,
      'usageSettings.save',
      this.context.db
        .insert(usageSettings)
        .values({ userId, createdAt: now, ...values })
        .onConflictDoUpdate({ target: usageSettings.userId, set: values })
        .returning(),
    );
    return settingsOf(rows[0]);
  }

  async isKnown(timeZone: string): Promise<boolean> {
    const result = await runLogged(
      this.context.logger,
      'usageSettings.isKnownZone',
      describedBy(
        this.context.db.execute(
          sql`SELECT 1 FROM pg_timezone_names WHERE name = ${timeZone} LIMIT 1`,
        ),
      ),
    );
    return result.rows.length > 0;
  }
}
