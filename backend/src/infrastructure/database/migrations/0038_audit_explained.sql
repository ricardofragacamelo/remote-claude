-- The trail says what happened to each invocation, and where it was born (plan 14, B-07).
--
-- `audit_entries` — a third line per invocation, and the link of every line:
--
--   decision 'concluded'  the outcome of an invocation (D-01): how it ended, how long it took and
--                         the exit code — never the output of the tool. One per invocation, by the
--                         unique key (session_id, tool_use_id, decision) 0006 already created.
--   outcome               'succeeded' · 'failed' · 'interrupted' · 'refused' — only on 'concluded'.
--   duration_ms           how long the tool ran, as the engine measured it; null when it did not say.
--   exit_code             the exit code of a shell, when the engine gives one; null otherwise.
--   workspace_path        the folder the session ran in (D-04).
--   engine, conversation_id
--                         the conversation, as plan 28's ConversationRef — never an engine's id in
--                         the name of a column (D-15).
--   prompt_id             the turn, opaque.
--   tracks_outcome        true on a 'recorded' line written since outcomes exist: the line saying of
--                         itself that an outcome was expected (D-05). Null on every older line.
--
-- The IP of whoever answered goes in the `ip` column 0003 created, on decision lines only (D-06).
--
-- Every column is nullable and has no default: no row is rewritten, and the trigger that refuses
-- UPDATE has nothing to refuse. The functions of the triggers are not touched — the floor of 2160
-- hours and the purge hold for the new lines because they hold for the table (S-14…S-16).
--
-- CHECKs: only 'concluded' carries an outcome, and it always does; only it carries a duration and an
-- exit code; it carries no verdict and its input is '{}' — repeating the input of a Write in a third
-- line would be dead weight; `tracks_outcome` only on a 'recorded' line.
--
-- Indexes, each with the query that justifies it:
--   (user_id, at)                                  the summary and the facets of a period
--   (user_id, workspace_path, seq)                 the folder filter and the sort by folder (D-11)
--   (user_id, tool_kind, seq)                      the sort by kind, both ways (D-11)
--   (user_id, duration_ms, seq) WHERE 'concluded'  the sort by duration (D-11)
--   GIN (input::text gin_trgm_ops)                 the search in the input (D-08); pg_trgm is a trusted
--                                                  extension since PostgreSQL 13 — the owner creates it
--
-- `audit_events_kind_known` gains 'audit.exported' (D-14): an export of the trail is a fact of it.
--
-- Idempotent: columns, indexes and the extension are created only if missing, every CHECK is dropped
-- and added again with the same text — run twice, it changes nothing the second time.
--
-- Reversal plan:
--   DROP INDEX IF EXISTS "audit_entries_input_trgm_idx";
--   DROP INDEX IF EXISTS "audit_entries_user_id_duration_ms_seq_idx";
--   DROP INDEX IF EXISTS "audit_entries_user_id_tool_kind_asc_seq_idx";
--   DROP INDEX IF EXISTS "audit_entries_user_id_workspace_path_seq_idx";
--   DROP INDEX IF EXISTS "audit_entries_user_id_at_idx";
--   ALTER TABLE "audit_entries" DROP CONSTRAINT IF EXISTS "audit_entries_outcome_known",
--     DROP CONSTRAINT IF EXISTS "audit_entries_outcome_only_concluded",
--     DROP CONSTRAINT IF EXISTS "audit_entries_concluded_is_bare",
--     DROP CONSTRAINT IF EXISTS "audit_entries_tracks_outcome_on_recorded";
--   ALTER TABLE "audit_entries" DROP CONSTRAINT "audit_entries_decision_known";
--   ALTER TABLE "audit_entries" ADD CONSTRAINT "audit_entries_decision_known"
--     CHECK ("decision" IN ('recorded', 'allowed', 'denied'));
--   (the 'concluded' rows must be gone first — the trail's own DELETE floor applies.)
--   ALTER TABLE "audit_entries" DROP COLUMN … each column above (a DROP COLUMN does not rewrite rows);
--   the CHECK of audit_events back to the list of 0037, after the 'audit.exported' rows are gone.
--
-- Never edit this file once it has been applied anywhere — create the next one instead.

CREATE EXTENSION IF NOT EXISTS "pg_trgm";

ALTER TABLE "audit_entries"
  ADD COLUMN IF NOT EXISTS "outcome" text,
  ADD COLUMN IF NOT EXISTS "duration_ms" bigint,
  ADD COLUMN IF NOT EXISTS "exit_code" integer,
  ADD COLUMN IF NOT EXISTS "workspace_path" text,
  ADD COLUMN IF NOT EXISTS "engine" text,
  ADD COLUMN IF NOT EXISTS "conversation_id" text,
  ADD COLUMN IF NOT EXISTS "prompt_id" text,
  ADD COLUMN IF NOT EXISTS "tracks_outcome" boolean;

ALTER TABLE "audit_entries" DROP CONSTRAINT IF EXISTS "audit_entries_decision_known";
ALTER TABLE "audit_entries" ADD CONSTRAINT "audit_entries_decision_known"
  CHECK ("decision" IN ('recorded', 'allowed', 'denied', 'concluded'));

ALTER TABLE "audit_entries" DROP CONSTRAINT IF EXISTS "audit_entries_outcome_known";
ALTER TABLE "audit_entries" ADD CONSTRAINT "audit_entries_outcome_known"
  CHECK ("outcome" IS NULL OR "outcome" IN ('succeeded', 'failed', 'interrupted', 'refused'));

-- Only the outcome line carries an outcome, and it always does.
ALTER TABLE "audit_entries" DROP CONSTRAINT IF EXISTS "audit_entries_outcome_only_concluded";
ALTER TABLE "audit_entries" ADD CONSTRAINT "audit_entries_outcome_only_concluded"
  CHECK (
    ("decision" = 'concluded') = ("outcome" IS NOT NULL)
    AND ("decision" = 'concluded' OR ("duration_ms" IS NULL AND "exit_code" IS NULL))
  );

-- The outcome line is a report, not a decision, and it does not repeat the input.
ALTER TABLE "audit_entries" DROP CONSTRAINT IF EXISTS "audit_entries_concluded_is_bare";
ALTER TABLE "audit_entries" ADD CONSTRAINT "audit_entries_concluded_is_bare"
  CHECK (
    "decision" <> 'concluded' OR (
      "input" = '{}'::jsonb
      AND "request_id" IS NULL AND "auto" IS NULL AND "rule_id" IS NULL AND "scope" IS NULL
      AND "resolved_by" IS NULL AND "resolved_from" IS NULL AND "resolved_by_device_id" IS NULL
    )
  );

ALTER TABLE "audit_entries" DROP CONSTRAINT IF EXISTS "audit_entries_tracks_outcome_on_recorded";
ALTER TABLE "audit_entries" ADD CONSTRAINT "audit_entries_tracks_outcome_on_recorded"
  CHECK ("tracks_outcome" IS NULL OR "decision" = 'recorded');

CREATE INDEX IF NOT EXISTS "audit_entries_user_id_at_idx"
  ON "audit_entries" ("user_id", "at");
CREATE INDEX IF NOT EXISTS "audit_entries_user_id_workspace_path_seq_idx"
  ON "audit_entries" ("user_id", "workspace_path", "seq");
CREATE INDEX IF NOT EXISTS "audit_entries_user_id_tool_kind_asc_seq_idx"
  ON "audit_entries" ("user_id", "tool_kind", "seq");
CREATE INDEX IF NOT EXISTS "audit_entries_user_id_duration_ms_seq_idx"
  ON "audit_entries" ("user_id", "duration_ms", "seq") WHERE "decision" = 'concluded';
CREATE INDEX IF NOT EXISTS "audit_entries_input_trgm_idx"
  ON "audit_entries" USING gin (("input"::text) gin_trgm_ops);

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
    'audit.exported'
  ));
