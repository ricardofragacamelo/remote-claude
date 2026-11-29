import { UsageTimeZoneUnknownError } from '@domain/usage';
import type {
  ManualRate,
  TimeZoneCatalog,
  UsageSettings,
  UsageSettingsRepository,
} from './ports/usage-settings.port';

/** What `PUT /usage/settings` writes: a zone always, and the manual rate or none (plan 16, B-13). */
export interface UsageSettingsChange {
  readonly timeZone: string;
  readonly rate: ManualRate | null;
}

/**
 * The settings of the usage screen (plan 16, B-13, D-04, D-05): the zone the user's days and
 * budget periods are cut in, and an optional manual rate to another currency.
 *
 * A change of zone holds for the queries at once and for the budgets from their next period — the
 * period in course keeps the start it had, so no alert of it is raised again (S-64): an alert is
 * keyed by the start of its period, which a later zone does not move.
 */
export class UsageSettingsUseCases {
  constructor(
    private readonly repository: UsageSettingsRepository,
    private readonly zones: TimeZoneCatalog,
  ) {}

  read(userId: string): Promise<UsageSettings> {
    return this.repository.read(userId);
  }

  /** @throws {UsageTimeZoneUnknownError} a zone the database does not know (S-63) */
  async update(userId: string, change: UsageSettingsChange): Promise<UsageSettings> {
    if (!(await this.zones.isKnown(change.timeZone))) {
      throw new UsageTimeZoneUnknownError(change.timeZone);
    }

    return this.repository.save(userId, change);
  }
}
