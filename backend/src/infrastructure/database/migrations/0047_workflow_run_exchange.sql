-- The exchange of runs (plan 33, F1/F2; ADR-028).
--
-- `workflow_runs` learns where an imported run came from: `origin_run_id` (its id at the origin),
-- `content_hash` (the sha256 of its record, parsed and canonical — D-12), `imported_at`,
-- `imported_by` and `imported_file_name`. The four are all set on an imported run and all NULL on a
-- native one (`workflow_runs_imported_fields`). `(user_id, origin_run_id, content_hash)` is unique
-- among the imported runs: the same package imported twice — even at the same time — writes once,
-- and the second gets `409 WORKFLOW_RUN_ALREADY_IMPORTED` (S-90, S-93).
--
-- `decisions` and `workflow_remediations` learn their `origin` (`native` by default — every row that
-- exists ran here): the box, the reminders, the deadline and the push read `origin = 'native'` only,
-- in the repository (33 · D-14, R-07).
--
-- `audit_events_kind_known` gains 'workflow.run.exported' (which runs, the format, the size) and
-- 'workflow.run.imported' (the origin id, the counts, the size) — never the content.
--
-- Idempotent: columns and index only if missing; each CHECK dropped and added again with the same text.
--
-- Reversal plan:
--   DROP INDEX IF EXISTS "workflow_runs_imported_key";
--   ALTER TABLE "workflow_runs" DROP CONSTRAINT IF EXISTS "workflow_runs_imported_fields",
--     DROP COLUMN "origin_run_id", "content_hash", "imported_at", "imported_by", "imported_file_name";
--   ALTER TABLE "decisions" DROP COLUMN "origin"; ALTER TABLE "workflow_remediations" DROP COLUMN "origin";
--   the CHECK of audit_events back to the list of 0044, after the rows of the two kinds are gone
--   (the trail's own DELETE floor applies) — and the imported runs removed first.
--
-- Never edit this file once it has been applied anywhere — create the next one instead.

ALTER TABLE "workflow_runs" ADD COLUMN IF NOT EXISTS "origin_run_id" text;
ALTER TABLE "workflow_runs" ADD COLUMN IF NOT EXISTS "content_hash" text;
ALTER TABLE "workflow_runs" ADD COLUMN IF NOT EXISTS "imported_at" timestamptz;
ALTER TABLE "workflow_runs" ADD COLUMN IF NOT EXISTS "imported_by" text;
ALTER TABLE "workflow_runs" ADD COLUMN IF NOT EXISTS "imported_file_name" text;

ALTER TABLE "workflow_runs" DROP CONSTRAINT IF EXISTS "workflow_runs_imported_fields";
ALTER TABLE "workflow_runs" ADD CONSTRAINT "workflow_runs_imported_fields"
  CHECK (
    ("origin" = 'imported') = (
      "origin_run_id" IS NOT NULL AND "content_hash" IS NOT NULL
      AND "imported_at" IS NOT NULL AND "imported_by" IS NOT NULL
    )
  );

CREATE UNIQUE INDEX IF NOT EXISTS "workflow_runs_imported_key"
  ON "workflow_runs" ("user_id", "origin_run_id", "content_hash") WHERE "origin" = 'imported';

ALTER TABLE "decisions" ADD COLUMN IF NOT EXISTS "origin" text NOT NULL DEFAULT 'native';
ALTER TABLE "decisions" DROP CONSTRAINT IF EXISTS "decisions_origin_known";
ALTER TABLE "decisions" ADD CONSTRAINT "decisions_origin_known"
  CHECK ("origin" IN ('native', 'imported'));

ALTER TABLE "workflow_remediations" ADD COLUMN IF NOT EXISTS "origin" text NOT NULL DEFAULT 'native';
ALTER TABLE "workflow_remediations" DROP CONSTRAINT IF EXISTS "workflow_remediations_origin_known";
ALTER TABLE "workflow_remediations" ADD CONSTRAINT "workflow_remediations_origin_known"
  CHECK ("origin" IN ('native', 'imported'));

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
    'decision.answered',
    'workflow.activated',
    'workflow.deactivated',
    'workflow.triggered',
    'workflow.remediated',
    'workflow.controlled',
    'workflow.exported',
    'workflow.imported',
    'workflow.importRefused',
    'workflow.run.exported',
    'workflow.run.imported'
  ));
