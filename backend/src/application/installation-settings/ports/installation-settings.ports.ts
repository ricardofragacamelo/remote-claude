import type {
  SettingDefinition,
  SettingProblem,
  StoredSetting,
} from '@domain/installation-settings';

import type { RecordAuditEventCommand } from '@application/audit';

/** Every variable of the environment, in the order and the groups of `.env.example`. */
export interface SettingsCatalog {
  readonly definitions: readonly SettingDefinition[];
}

/** A write of the table that lost to another one, or an outcome of removing a row. */
export type StoreOutcome =
  | { readonly kind: 'written'; readonly row: StoredSetting }
  | { readonly kind: 'changed'; readonly revision: string };
export type RemoveOutcome =
  'removed' | 'absent' | { readonly kind: 'changed'; readonly revision: string };

/** A value to store, by whom and when. */
export interface StoredChange {
  readonly key: string;
  readonly value: string;
  readonly by: string;
  readonly at: Date;
}

/** The table of what the screen changed (`installation_settings`). */
export interface StoredSettings {
  all(): Promise<StoredSetting[]>;
  /**
   * Stores `value` if the row is still at `revision` (`NOTHING_STORED` for "no row"); otherwise
   * reports the revision it is at.
   */
  write(change: StoredChange, revision: string): Promise<StoreOutcome>;
  /** Removes the row if it is still at `revision`. */
  remove(key: string, revision: string): Promise<RemoveOutcome>;
}

/**
 * The configuration of the process: what the environment said, what the boot accepted from the
 * table, and the values in force — and the one place a value is checked and applied.
 */
export interface LiveConfiguration {
  /** The backend was started with `--env-only`: stored values are kept, never used. */
  readonly tableIgnored: boolean;
  /** What `--set` gave `key` on the command line. */
  commandLineOf(key: string): string | undefined;
  /** What the environment of the process says of `key`. */
  environmentOf(key: string): string | undefined;
  /** The value the backend works with now. */
  inEffectOf(key: string): string | undefined;
  /** Why the boot refused the stored value of `key`, if it did. */
  rejectedAtBootOf(key: string): string | null;
  /**
   * What would be wrong with the configuration of the next boot if the stored values were
   * `stored`, put on `key` — the variable changed —, or `null` when it is valid. A problem a change
   * of `key` causes on another variable is a `relation` with that one.
   */
  problemOf(stored: Readonly<Record<string, string>>, key: string): SettingProblem | null;
  /**
   * Puts the values of the `runtime` variables of `stored` in force, at once — unless the command
   * line sets them, or the table is ignored.
   */
  applyRuntime(stored: Readonly<Record<string, string>>): void;
  /** Forgets the refusal at boot of `key`, once its row is replaced or removed. */
  clearRejection(key: string): void;
}

/** Writes one fact of the trail — `RecordAuditEventUseCase`, seen from this module. */
export interface SettingsTrail {
  execute(command: RecordAuditEventCommand): Promise<string>;
}

export const SETTINGS_CATALOG = Symbol('SettingsCatalog');
export const STORED_SETTINGS = Symbol('StoredSettings');
export const LIVE_CONFIGURATION = Symbol('LiveConfiguration');
export const SETTINGS_TRAIL = Symbol('SettingsTrail');
