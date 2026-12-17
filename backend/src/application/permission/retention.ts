/**
 * How many days the audit trail keeps, now: a number fixed at construction, or the function that
 * reads the configuration in force — it changes on the settings screen (ADR-033).
 */
export function retentionDaysOf(retention: number | (() => number)): number {
  return typeof retention === 'number' ? retention : retention();
}
