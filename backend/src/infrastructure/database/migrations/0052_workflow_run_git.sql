-- Git and the folder of the work of a run (plan 34, F4).
--
-- `workflow_runs.work_folder` is the folder a run of work holds — its workflow writes `git`, without
-- a worktree of its own: the folder resolved at admission. One run at a time holds a folder (D-19):
-- the partial unique index below refuses a second while the first has not finished, and a run that
-- finished — succeeded, failed, stopped — lets it go; an `interrupted` or a `waiting` one holds it
-- (S-117, S-119). `NULL` for every other run.
--
-- `workflow_runs.git` is what the run did with git: the folder it works in (its worktree, when it
-- has one), the branch, the commit it started from, whether the folder is a repository at all.
--
-- `audit_events_kind_known` gains 'workflow.committed': every commit a run made — the branch, the
-- sha, the batch, the folder — never the diff (S-120).
--
-- Idempotent: columns and index only if missing; the CHECK dropped and added again with the same text.
--
-- Reversal plan:
--   DROP INDEX IF EXISTS "workflow_runs_work_folder_busy";
--   ALTER TABLE "workflow_runs" DROP COLUMN IF EXISTS "work_folder", DROP COLUMN IF EXISTS "git";
--   the CHECK written again without 'workflow.committed' (no row may hold it).
--
-- Never edit this file once it has been applied anywhere — create the next one instead.

ALTER TABLE "workflow_runs" ADD COLUMN IF NOT EXISTS "work_folder" text;
ALTER TABLE "workflow_runs" ADD COLUMN IF NOT EXISTS "git" jsonb;

CREATE UNIQUE INDEX IF NOT EXISTS "workflow_runs_work_folder_busy"
  ON "workflow_runs" ("work_folder")
  WHERE "work_folder" IS NOT NULL AND "finished_at" IS NULL;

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
    'workflow.run.imported',
    'workflow.verified',
    'workflow.committed'
  ));
