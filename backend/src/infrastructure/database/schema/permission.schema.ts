import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

import { auditColumns, invocationColumns } from './columns';

/**
 * The `permission_requests` table: what was asked of a human, and how it ended.
 *
 * It is a **history** and not a trail, which is why it has no trigger refusing `UPDATE`. A row is
 * written twice — once when the question is put to somebody, once when it is settled — and the
 * second write is the same fact reaching its conclusion rather than a record being rewritten. The
 * append-only record of what was *executed* is `audit_entries`, and nothing here touches it.
 *
 * The id is the engine's `requestId`: the idempotency key of the whole flow. Never `tool_use_id`,
 * which the engine does not always give and which repeats across a redelivery.
 *
 * See docs/architecture/backend/05-persistence.md and
 * docs/plans/01-live-session/F4-permission.md.
 */
export const permissionRequests = pgTable(
  'permission_requests',
  {
    id: text('id').primaryKey(),
    // The same six columns as the trail: they name the same event, and writing them out twice is
    // six chances for the two records of one invocation to stop lining up.
    ...invocationColumns,
    riskHint: text('risk_hint').notNull(),
    status: text('status').notNull(),
    decision: text('decision'),
    reason: text('reason'),
    scope: text('scope'),
    resolvedBy: text('resolved_by'),
    resolvedFrom: text('resolved_from'),
    auto: boolean('auto'),
    /** The rule that answered, when one did. No foreign key: a `session` rule is never stored. */
    ruleId: text('rule_id'),
    /**
     * Why nobody was asked, when nobody was (plan 32, B-27, migration 0043): a rule, Permitir tudo,
     * the read-only gate, or the policy of a workflow's session. `NULL` when a person answered or
     * the deadline passed, and on a row written before it.
     */
    via: text('via'),
    /**
     * What the person answered to a question — by question, the labels and the free answer apart.
     * `NULL` on every other request, and on a row written before `0019` (plan 24, D-12).
     */
    answers: jsonb('answers'),
    /**
     * A question or a plan a workflow answers (plan 35, migration 0054): the workflow that took it,
     * while it does; what it would have answered and why it came back, once it did; and the workflow,
     * run and step that answered. `NULL` on every other request, and on a row written before.
     */
    handledBy: jsonb('handled_by'),
    recommendation: jsonb('recommendation'),
    handedOverReason: text('handed_over_reason'),
    answeredBy: jsonb('answered_by'),
    extensionsUsed: integer('extensions_used').notNull().default(0),
    requestedAt: timestamp('requested_at', { withTimezone: true }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    ...auditColumns,
  },
  (table) => [
    index('permission_requests_session_id_requested_at_idx').on(
      table.sessionId,
      table.requestedAt.desc(),
    ),
    index('permission_requests_user_id_requested_at_idx').on(
      table.userId,
      table.requestedAt.desc(),
    ),
    // The history of a session finds the questions it asked by the tool call (plan 24, B-21).
    index('permission_requests_tool_use_id_idx').on(table.toolUseId),
    check(
      'permission_requests_status_known',
      sql`${table.status} IN ('pending', 'resolved', 'expired')`,
    ),
    check(
      'permission_requests_decision_known',
      sql`${table.decision} IS NULL OR ${table.decision} IN ('allow', 'deny')`,
    ),
    check(
      'permission_requests_via_known',
      sql`${table.via} IS NULL OR ${table.via} IN ('rule', 'allowAll', 'readOnly', 'sessionPolicy', 'rulesOnly', 'workflow')`,
    ),
    check(
      'permission_requests_handed_over_reason_known',
      sql`${table.handedOverReason} IS NULL OR ${table.handedOverReason} IN ('unsure', 'lowConfidence', 'invalidAnswer', 'invalidOutput', 'timeout', 'failed', 'conflict')`,
    ),
    check(
      'permission_requests_risk_hint_known',
      sql`${table.riskHint} IN ('read', 'write', 'destructive')`,
    ),
    // Silence never authorises, and the database says so too: a decision nobody made can only be
    // a refusal. A constraint rather than a comment, because this is the one invariant of the
    // product that has to survive a bug of ours.
    check(
      'permission_requests_auto_allow_needs_author',
      sql`${table.auto} IS NOT TRUE OR ${table.decision} IS DISTINCT FROM 'allow' OR ${table.resolvedBy} IS NOT NULL`,
    ),
  ],
);
