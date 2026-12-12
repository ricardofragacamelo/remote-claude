-- Questions and plans a workflow answers (plan 35, ADR-030):
--
-- - `permission_requests.handled_by`: the workflow that took a question or a plan to answer it
--   (`{ workflowId, workflowName, runId, step }`), while it does — `NULL` before, once handed back,
--   and on every tool;
-- - `recommendation`: what the workflow would have answered, once it handed the request back;
-- - `handed_over_reason`: why it came back — a closed code (`unsure`, `lowConfidence`,
--   `invalidAnswer`, `invalidOutput`, `timeout`, `failed`, `conflict`);
-- - `answered_by`: the workflow, run and step that answered, when `via` is `workflow`;
-- - `permission_requests_via_known` gains 'workflow';
-- - `audit_events_kind_known` gains 'permission.workflowClaimed', 'permission.workflowAnswered' and
--   'permission.handedOver': ids, the workflow's name, the run and the reason — never the question nor
--   the answer.
--
-- Rows written before keep every new column `NULL`.
--
-- Idempotent: the columns only when absent, and each CHECK dropped and added again.
--
-- Reversal plan:
--   ALTER TABLE "permission_requests" DROP COLUMN "handled_by", DROP COLUMN "recommendation",
--     DROP COLUMN "handed_over_reason", DROP COLUMN "answered_by";
--   the CHECK of `via` back to the list of 0043, after the 'workflow' rows are gone; the CHECK of
--   audit_events back to the list of 0052, after the three kinds' rows are gone (the trail's own
--   DELETE floor applies).
--
-- Never edit this file once it has been applied anywhere — create the next one instead.

ALTER TABLE "permission_requests" ADD COLUMN IF NOT EXISTS "handled_by" jsonb;
ALTER TABLE "permission_requests" ADD COLUMN IF NOT EXISTS "recommendation" jsonb;
ALTER TABLE "permission_requests" ADD COLUMN IF NOT EXISTS "handed_over_reason" text;
ALTER TABLE "permission_requests" ADD COLUMN IF NOT EXISTS "answered_by" jsonb;

ALTER TABLE "permission_requests" DROP CONSTRAINT IF EXISTS "permission_requests_via_known";
ALTER TABLE "permission_requests" ADD CONSTRAINT "permission_requests_via_known"
  CHECK ("via" IS NULL OR "via" IN ('rule', 'allowAll', 'readOnly', 'sessionPolicy', 'rulesOnly', 'workflow'));

ALTER TABLE "permission_requests" DROP CONSTRAINT IF EXISTS "permission_requests_handed_over_reason_known";
ALTER TABLE "permission_requests" ADD CONSTRAINT "permission_requests_handed_over_reason_known"
  CHECK ("handed_over_reason" IS NULL OR "handed_over_reason" IN ('unsure', 'lowConfidence', 'invalidAnswer', 'invalidOutput', 'timeout', 'failed', 'conflict'));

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
    'workflow.committed',
    'permission.workflowClaimed',
    'permission.workflowAnswered',
    'permission.handedOver'
  ));
