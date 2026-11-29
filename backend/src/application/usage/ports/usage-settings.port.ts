/** A manual rate to another currency: how much of it one dollar is, and when the person said so. */
export interface ManualRate {
  readonly currency: string;
  /** A decimal with up to six places. */
  readonly value: string;
  /** `YYYY-MM-DD`. */
  readonly informedOn: string;
}

/** How one user reads their usage (plan 16, B-13). */
export interface UsageSettings {
  /** An IANA zone, or `null` until the first visit records the browser's. */
  readonly timeZone: string | null;
  readonly rate: ManualRate | null;
}

/** Where the settings of each user are kept. */
export interface UsageSettingsRepository {
  read(userId: string): Promise<UsageSettings>;
  save(
    userId: string,
    settings: { readonly timeZone: string; readonly rate: ManualRate | null },
  ): Promise<UsageSettings>;
}

/**
 * The zones the database knows — the same base every query cuts days with, so a zone the screen
 * accepts is a zone the series can use (`pg_timezone_names`, S-63).
 */
export interface TimeZoneCatalog {
  isKnown(timeZone: string): Promise<boolean>;
}

export const USAGE_SETTINGS_REPOSITORY = Symbol('UsageSettingsRepository');
export const TIME_ZONE_CATALOG = Symbol('TimeZoneCatalog');
