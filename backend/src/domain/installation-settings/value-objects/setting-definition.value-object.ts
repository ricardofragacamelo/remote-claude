/**
 * When a change made on the screen takes effect (ADR-033):
 *
 * - `runtime` — at once, for whatever starts after the change;
 * - `restart` — at the next boot, which reads the stored value before building the configuration;
 * - `file` — never from the screen: only the environment sets it.
 */
export const SETTING_APPLIES = ['runtime', 'restart', 'file'] as const;
export type SettingApply = (typeof SETTING_APPLIES)[number];

/**
 * Why a variable is set by the environment alone:
 *
 * - `database` — it is the way to the database the table lives in;
 * - `stack` — Compose, a script or the web build reads it too, and the two would disagree;
 * - `authority` — it decides who may change the screen itself;
 * - `unread` — it is declared, and nothing of the system reads it today: changing it changes nothing.
 */
export const FILE_REASONS = ['database', 'stack', 'authority', 'unread'] as const;
export type FileReason = (typeof FILE_REASONS)[number];

/** How the screen asks for a value: a number with bounds, one of a list, or free text. */
export const SETTING_KINDS = ['number', 'option', 'text'] as const;
export type SettingKind = (typeof SETTING_KINDS)[number];

/** One variable of the environment, as the catalogue describes it. */
export interface SettingDefinition {
  /** The variable, as the environment names it. */
  readonly key: string;
  /** The same name in the vocabulary of the catalogues of text (`workflowMaxTimeout`). */
  readonly id: string;
  /** The group of `.env.example` it belongs to. */
  readonly group: string;
  /** The engine whose extension owns it, or `null` for the core. */
  readonly engine: string | null;
  readonly apply: SettingApply;
  /** Set only, and always, when `apply` is `file`. */
  readonly fileReason: FileReason | null;
  /** Its value never leaves the backend. */
  readonly secret: boolean;
  readonly kind: SettingKind;
  readonly min: number | null;
  readonly max: number | null;
  /** The values it takes, for an `option`; extra words a `number` also takes (`off`). */
  readonly options: readonly string[];
  /** What the code uses when the environment says nothing, as text; `null` when it has none. */
  readonly codeDefault: string | null;
}

/** A value the screen stored, with who stored it and when. */
export interface StoredSetting {
  readonly key: string;
  readonly value: string;
  /** Changes on every write: what an `If-Match` names. */
  readonly revision: string;
  readonly updatedAt: Date;
  readonly updatedBy: string;
}

/** The revision of a variable with nothing stored. */
export const NOTHING_STORED = '0';

/** The longest value the screen stores, in UTF-16 units. */
export const SETTING_VALUE_MAX_LENGTH = 4096;
