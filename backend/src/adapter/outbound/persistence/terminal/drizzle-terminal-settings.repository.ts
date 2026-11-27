import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';

import type { TerminalSettingsRepository } from '@application/terminal';
import type { UserId } from '@domain/auth';
import type { TerminalSettings } from '@domain/terminal';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { terminalSettings } from '@infra/database/schema';
import type { StoredShellProfile } from '@infra/database/schema/terminal-settings.schema';
import { runLogged } from '../query-logging';

/** The three fields of each profile, copied — the same shape in the row and in the domain. */
function copyProfiles(profiles: readonly StoredShellProfile[]): StoredShellProfile[] {
  return profiles.map((profile) => ({
    name: profile.name,
    path: profile.path,
    args: [...profile.args],
  }));
}

/**
 * `terminal_settings`, in PostgreSQL (plan 12, B-14) — one row per user, replaced whole on every save.
 * It fetches and it writes; whether a profile is valid was decided before it got here.
 */
@Injectable()
export class DrizzleTerminalSettingsRepository implements TerminalSettingsRepository {
  constructor(@Inject(PERSISTENCE_CONTEXT) private readonly context: PersistenceContext) {}

  async find(userId: UserId): Promise<TerminalSettings | null> {
    const rows = await runLogged(
      this.context.logger,
      'terminal.settings.find',
      this.context.db
        .select()
        .from(terminalSettings)
        .where(eq(terminalSettings.userId, userId.value))
        .limit(1),
    );

    const row = rows[0];
    return row === undefined
      ? null
      : {
          custom: copyProfiles(row.customProfiles),
          defaultProfile: row.defaultProfile,
          shellIntegration: row.shellIntegration,
        };
  }

  async save(userId: UserId, settings: TerminalSettings, at: Date): Promise<void> {
    const values = {
      customProfiles: copyProfiles(settings.custom),
      defaultProfile: settings.defaultProfile,
      shellIntegration: settings.shellIntegration,
      updatedAt: at,
    };

    await runLogged(
      this.context.logger,
      'terminal.settings.save',
      this.context.db
        .insert(terminalSettings)
        .values({ userId: userId.value, ...values, createdAt: at })
        .onConflictDoUpdate({ target: terminalSettings.userId, set: values }),
    );
  }
}
