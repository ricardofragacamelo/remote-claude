import { z } from 'zod';

import type { AuditEventPagePayload } from '@remote-claude/contracts';

import type { AuditEventPage, AuditEventRecord, TimelineEvent } from '@application/audit';
import { pageQuery } from './audit.dto';

/**
 * What `GET /audit-events` may be asked. The owner is not a parameter — it is the caller.
 *
 * `kind` is a prefix: `file.` is every fact about the person's files, `file.written` only the saves.
 * Letters and dots, nothing else, so it can never smuggle a wildcard of its own into the query. The
 * cursor is opaque to the client and a `seq` here: digits, no sign, no leading zero.
 */
export const auditEventsQuerySchema = z.object({
  kind: z
    .string()
    .regex(/^[a-zA-Z]+(\.[a-zA-Z]*)?$/)
    .optional(),
  ...pageQuery,
});

export type AuditEventsQuery = z.infer<typeof auditEventsQuerySchema>;

/** Shared with `GET /permission-rules/:ruleId/history` (plan 15, B-11) — the same facts, filtered. */
export function toAuditEventDto({
  event,
}: AuditEventRecord): AuditEventPagePayload['events'][number] {
  return toEventFactDto(event);
}

/**
 * One fact of the account as the client sees it — the same shape on every route that reads one
 * (`/audit-events`, the timeline and the permanent address of plan 14), whatever its kind.
 */
export function toEventFactDto(
  fact: Omit<TimelineEvent, 'seq'>,
): AuditEventPagePayload['events'][number] {
  return {
    id: fact.id,
    kind: fact.kind,
    subjectId: fact.subjectId,
    subjectLabel: fact.subjectLabel,
    details: fact.details === null ? null : { ...fact.details },
    at: fact.at.toISOString(),
  };
}

export function toAuditEventPageDto(page: AuditEventPage): AuditEventPagePayload {
  return {
    events: page.records.map(toAuditEventDto),
    nextCursor: page.nextCursor === null ? null : String(page.nextCursor),
  };
}
