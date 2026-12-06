import type { AuditEntry } from '@domain/audit';

/**
 * How the trail is written.
 *
 * Write only, and that is the whole interface on purpose: `audit` is write-only to every other
 * module — everybody writes, nobody reads from inside the flow
 * (docs/architecture/backend/03-modules.md). Reading it back is the query's, through
 * {@link import('./audit-trail.reader').AuditTrailReader} — a port of its own, wired only into the
 * query, never through this one.
 *
 * There is no `update` and no `delete`, and the absence is structural rather than polite: the
 * table's own trigger aborts both, so a method here would be an operation that cannot succeed.
 */
export interface AuditRepository {
  /**
   * Writes one line.
   *
   * @returns the `seq` the line got, or `null` when the unique key absorbed it as a redelivery of a
   *   line already written — what tells the live trail whether there is something new (plan 14, B-24)
   */
  append(entry: AuditEntry): Promise<number | null>;
}

export const AUDIT_REPOSITORY = Symbol('AuditRepository');
