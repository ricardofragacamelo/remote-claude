-- The decision box (plan 31, B-05): `decisions`.
--
-- What waits for a person to decide, opened by whoever needs the answer — the workflow of plans 32
-- and 34, through `OpenDecisionUseCase`. The pending permission requests of the sessions are NOT here:
-- they are projected from the registry in memory when the box is read, and die with the process like
-- the request (31 · D-02).
--
-- The id is a ULID minted by the domain. `(user_id, idempotency_key)` is unique: opening with the same
-- key returns the same decision, with no second row (S-25). `questions` (each with its own
-- recommendation — D-22), `evidence`, `source_ref` and `answer` are jsonb: their shape is the
-- contract's, and nothing reads inside them but the retention (`source_ref ? 'runId'`, D-12).
--
-- Answering is atomic between processes: `UPDATE … WHERE id = $1 AND status = 'open'` — nothing updated
-- means somebody got there first, and the same transaction reads the winner (S-22). The deadline job
-- writes through the same predicate (S-67). `reminders_sent` counts the reminder steps already sent,
-- written BEFORE the push (S-64). `created_at` has no default: it is the application's clock, and the
-- reminders and the retention count from it.
--
-- Indexes, each with the query it serves: `(user_id, status)` for the box and its counter; the
-- deadline of the open ones (partial) for the deadline job; the open, blocking, unseen ones (partial)
-- for the reminders; `closed_at` (partial) for the retention and `(user_id, closed_at DESC, id DESC)`
-- (partial) for the page of recent ones; the unique pair for the idempotent opening.
--
-- `audit_events_kind_known` gains 'decision.answered' (B-06): a person answering a decision, from which
-- device and address, the options chosen — never a text.
--
-- Idempotent: the table and its indexes are created only if missing; the CHECK of audit_events is
-- dropped and added again with the same text.
--
-- Reversal plan:
--   DROP TABLE IF EXISTS "decisions";
--   the CHECK of audit_events back to the list of 0038, after the 'decision.answered' rows are gone
--   (the trail's own DELETE floor applies).
--
-- Never edit this file once it has been applied anywhere — create the next one instead.

CREATE TABLE IF NOT EXISTS "decisions" (
  "id" text PRIMARY KEY,
  "user_id" text NOT NULL,
  "idempotency_key" text NOT NULL,
  "source" text NOT NULL,
  "source_ref" jsonb,
  "title" text NOT NULL,
  "context" text,
  "questions" jsonb NOT NULL,
  "evidence" jsonb NOT NULL,
  "blocks" text,
  "deadline" timestamptz,
  "on_deadline" text,
  "status" text NOT NULL,
  "answer" jsonb NOT NULL,
  "answered_by" text,
  "answered_from" text,
  "answered_by_device_id" text,
  "answered_at" timestamptz,
  "closed_reason" text,
  "closed_at" timestamptz,
  "seen_at" timestamptz,
  "reminders_sent" integer NOT NULL DEFAULT 0,
  "created_at" timestamptz NOT NULL,
  CONSTRAINT "decisions_status_known"
    CHECK ("status" IN ('open', 'answered', 'superseded', 'cancelled', 'expired')),
  CONSTRAINT "decisions_blocks_known" CHECK ("blocks" IS NULL OR "blocks" IN ('run', 'item')),
  CONSTRAINT "decisions_on_deadline_known"
    CHECK ("on_deadline" IS NULL OR "on_deadline" IN ('recommended', 'stop')),
  CONSTRAINT "decisions_answered_by_known"
    CHECK ("answered_by" IS NULL OR "answered_by" IN ('user', 'deadline')),
  CONSTRAINT "decisions_answered_from_known"
    CHECK ("answered_from" IS NULL OR "answered_from" IN ('web', 'mobile')),
  CONSTRAINT "decisions_closed_has_instant" CHECK (("status" = 'open') = ("closed_at" IS NULL)),
  CONSTRAINT "decisions_reminders_sent_range" CHECK ("reminders_sent" >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS "decisions_user_id_idempotency_key_key"
  ON "decisions" ("user_id", "idempotency_key");
CREATE INDEX IF NOT EXISTS "decisions_user_id_status_idx"
  ON "decisions" ("user_id", "status");
CREATE INDEX IF NOT EXISTS "decisions_deadline_open_idx"
  ON "decisions" ("deadline") WHERE "status" = 'open' AND "deadline" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "decisions_remindable_idx"
  ON "decisions" ("created_at")
  WHERE "status" = 'open' AND "blocks" IS NOT NULL AND "seen_at" IS NULL;
CREATE INDEX IF NOT EXISTS "decisions_closed_at_idx"
  ON "decisions" ("closed_at") WHERE "closed_at" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "decisions_user_id_recent_idx"
  ON "decisions" ("user_id", "closed_at" DESC, "id" DESC) WHERE "closed_at" IS NOT NULL;

ALTER TABLE "audit_events" DROP CONSTRAINT IF EXISTS "audit_events_kind_known";
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_kind_known"
  CHECK ("kind" IN (
    'device.registered',
    'device.approved',
    'device.revoked',
    'device.expired',
    'device.renamed',
    'device.pushTested',
    'permission.ruleGranted',
    'permission.ruleRevoked',
    'permission.ruleExpiryChanged',
    'permission.rulesExported',
    'permission.rulesImported',
    'session.resumed',
    'session.forked',
    'session.filesRewound',
    'file.created',
    'file.written',
    'file.moved',
    'file.copied',
    'file.deleted',
    'file.failed',
    'file.downloaded',
    'file.restored',
    'agentSettings.defaultsChanged',
    'mcp.serverAdded',
    'mcp.serverChanged',
    'mcp.serverRemoved',
    'mcp.serverToggled',
    'mcp.serverTested',
    'mcp.projectServerApproved',
    'mcp.projectServerRejected',
    'engine.pluginAdded',
    'engine.pluginUpdated',
    'engine.pluginToggled',
    'engine.pluginRemoved',
    'engine.skillSourceToggled',
    'engine.diagnosticsProbed',
    'terminal.opened',
    'terminal.attached',
    'terminal.closed',
    'diagnostics.logLevelChanged',
    'diagnostics.logsExported',
    'usage.budgetCreated',
    'usage.budgetUpdated',
    'usage.budgetDeleted',
    'audit.exported',
    'decision.answered'
  ));
