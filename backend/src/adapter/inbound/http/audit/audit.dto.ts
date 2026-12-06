import { z } from 'zod';

import type { AuditTrailPagePayload } from '@remote-claude/contracts';

import { AUDIT_TRAIL_DECISIONS } from '@domain/audit';
import type { AuditDecision } from '@domain/audit';
import type { DisclosedAuditPage, DisclosedAuditRecord } from '@application/audit';

/** How many entries a page holds when the client does not say, and the most it may ask for. */
export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 100;

/**
 * Where a page of a trail starts and how long it is — both trails page the same way.
 *
 * The cursor is opaque to the client and is a `seq` here: digits, no sign, no leading zero —
 * anything else is a cursor this server never handed out.
 */
export const pageQuery = {
  cursor: z
    .string()
    .regex(/^[1-9]\d{0,14}$/)
    .optional(),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).optional(),
};

/**
 * Where a page starts and how long it is, as the readers take it: the cursor back to the `seq` it
 * was made of — `null` for the top — and the size the client asked for, or the default.
 */
export function pageOf(query: {
  readonly cursor?: string | undefined;
  readonly limit?: number | undefined;
}): {
  readonly before: number | null;
  readonly limit: number;
} {
  return {
    before: query.cursor === undefined ? null : Number(query.cursor),
    limit: query.limit ?? DEFAULT_PAGE_SIZE,
  };
}

/**
 * What `GET /audit-entries` may be asked. Every filter is optional; the owner never is, and it is
 * not a parameter — it is the caller.
 *
 * Format only, as everywhere at this edge. The cursor is opaque to the client and is a `seq` here:
 * digits, no sign, no leading zero — anything else is a cursor this server never handed out.
 */
export const auditTrailQuerySchema = z
  .object({
    sessionId: z.string().min(1).max(64).optional(),
    toolName: z.string().min(1).max(128).optional(),
    /** The canonical kind of the call — `shell`, `file.edit` (plan 28, B-33). */
    kind: z
      .string()
      .regex(/^[a-z]+(?:\.[a-z]+)*$/)
      .max(64)
      .optional(),
    decision: z.enum(AUDIT_TRAIL_DECISIONS).optional(),
    /** Inclusive. */
    from: z.iso.datetime({ offset: true }).optional(),
    /** Exclusive. */
    to: z.iso.datetime({ offset: true }).optional(),
    /** Only the entries a permission rule answered — "14 usos" opens to these lines (plan 15, B-11). */
    ruleId: z.string().min(1).max(64).optional(),
    ...pageQuery,
  })
  // A window that ends before it starts is a client's mistake, and an empty page would hide it.
  // Compared as instants and not as strings: two offsets make the text order lie.
  .refine(
    (query) =>
      query.from === undefined ||
      query.to === undefined ||
      Date.parse(query.from) <= Date.parse(query.to),
    { path: ['to'], message: 'the period ends before it starts' },
  );

export type AuditTrailQuery = z.infer<typeof auditTrailQuerySchema>;

/** The transport shape of one entry. */
export function toAuditEntryDto({
  entry,
  traceId,
  disclosed,
  kind,
}: DisclosedAuditRecord): AuditTrailPagePayload['entries'][number] {
  const verdict = entry.verdict;

  return {
    id: entry.id,
    sessionId: entry.sessionId.value,
    toolUseId: entry.toolUseId,
    toolName: entry.toolName,
    kind,
    input: disclosed,
    decision: trailDecisionOf(entry.decision),
    at: entry.at.toISOString(),
    traceId,
    verdict:
      verdict === null
        ? null
        : {
            requestId: verdict.requestId,
            auto: verdict.auto,
            ruleId: verdict.ruleId,
            scope: verdict.scope,
            resolvedBy: verdict.resolvedBy?.value ?? null,
            resolvedFrom: verdict.resolvedFrom,
          },
  };
}

/**
 * A decision as `/audit-entries` has always said it. The reader never brings an outcome line here
 * (plan 14, S-70); one that arrived would be a bug of ours, and it is said, never relabelled.
 *
 * @throws {Error} on a `concluded` line
 */
export function trailDecisionOf(decision: AuditDecision): (typeof AUDIT_TRAIL_DECISIONS)[number] {
  if (decision === 'concluded') {
    throw new Error('an outcome line never reaches GET /audit-entries');
  }
  return decision;
}

/** The transport shape of a page. */
export function toAuditTrailPageDto(page: DisclosedAuditPage): AuditTrailPagePayload {
  return {
    entries: page.records.map(toAuditEntryDto),
    nextCursor: page.nextCursor === null ? null : String(page.nextCursor),
  };
}
