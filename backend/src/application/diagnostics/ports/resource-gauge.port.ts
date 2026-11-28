/**
 * Something the installation holds open, counted by the module that owns it (plan 18, B-27, D-15):
 * the folders watched (plan 07), the terminals open (plan 12). The health reads it through this port
 * and never the inside of the module.
 */
export interface ResourceGauge {
  /** Stable — the id of its item. */
  readonly id: string;
  /** What the item says, with `count` and `limit` as its params. */
  readonly messageKey: string;
  /** What it says at the ceiling — absent when it has none worth a warning. */
  readonly atLimit?: { readonly messageKey: string };
  /** Whether the module is on at this installation — a gauge of one that is off is absent. */
  available(): boolean;
  count(): number;
  /** The ceiling, or `null` when the module has none for the whole installation. */
  limit(): number | null;
}
