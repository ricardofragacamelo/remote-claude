import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';

import { ID_GENERATOR } from '@application/shared';
import type {
  RemoveOutcome,
  StoredChange,
  StoredSettings,
  StoreOutcome,
} from '@application/installation-settings';
import { NOTHING_STORED } from '@domain/installation-settings';
import type { StoredSetting } from '@domain/installation-settings';
import type { IdGenerator } from '@domain/shared';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { installationSettings } from '@infra/database/schema';
import { runLogged } from '../query-logging';

type Row = typeof installationSettings.$inferSelect;

function storedOf(row: Row): StoredSetting {
  return {
    key: row.key,
    value: row.value,
    revision: row.revision,
    updatedAt: row.updatedAt,
    updatedBy: row.updatedBy,
  };
}

/**
 * `installation_settings`, in PostgreSQL (ADR-033): what the screen changed, one row per variable.
 * Every write and every removal names the revision it read, and loses — telling the one in force —
 * when another got there first.
 */
@Injectable()
export class DrizzleStoredSettings implements StoredSettings {
  constructor(
    @Inject(PERSISTENCE_CONTEXT) private readonly context: PersistenceContext,
    @Inject(ID_GENERATOR) private readonly ids: IdGenerator,
  ) {}

  async all(): Promise<StoredSetting[]> {
    const rows = await runLogged(
      this.context.logger,
      'installationSettings.all',
      this.context.db.select().from(installationSettings).orderBy(installationSettings.key),
    );
    return rows.map(storedOf);
  }

  async write(change: StoredChange, revision: string): Promise<StoreOutcome> {
    const values = {
      value: change.value,
      revision: this.ids.next(),
      updatedBy: change.by,
      updatedAt: change.at,
    };
    const rows =
      revision === NOTHING_STORED
        ? await runLogged(
            this.context.logger,
            'installationSettings.insert',
            this.context.db
              .insert(installationSettings)
              .values({ key: change.key, ...values, createdAt: change.at })
              .onConflictDoNothing()
              .returning(),
          )
        : await runLogged(
            this.context.logger,
            'installationSettings.update',
            this.context.db
              .update(installationSettings)
              .set(values)
              .where(this.at(change.key, revision))
              .returning(),
          );

    const row = rows[0];
    return row === undefined
      ? { kind: 'changed', revision: await this.revisionOf(change.key) }
      : { kind: 'written', row: storedOf(row) };
  }

  async remove(key: string, revision: string): Promise<RemoveOutcome> {
    const rows = await runLogged(
      this.context.logger,
      'installationSettings.remove',
      this.context.db.delete(installationSettings).where(this.at(key, revision)).returning(),
    );
    return rows.length > 0 ? 'removed' : { kind: 'changed', revision: await this.revisionOf(key) };
  }

  private at(key: string, revision: string) {
    return and(eq(installationSettings.key, key), eq(installationSettings.revision, revision));
  }

  private async revisionOf(key: string): Promise<string> {
    const rows = await runLogged(
      this.context.logger,
      'installationSettings.revision',
      this.context.db
        .select({ revision: installationSettings.revision })
        .from(installationSettings)
        .where(eq(installationSettings.key, key))
        .limit(1),
    );
    return rows[0]?.revision ?? NOTHING_STORED;
  }
}
