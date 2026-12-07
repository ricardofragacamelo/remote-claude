-- The controls of a run and the policy of a workflow's session (plan 32, B-27, B-29):
--
-- - `permission_requests.via` says why nobody was asked about a settled request — a rule, Permitir
--   tudo, the read-only gate, or the policy a workflow opened the session with: its list approved in
--   advance (`sessionPolicy`) or rules alone (`rulesOnly`). `NULL` when a person answered, the
--   deadline passed, or on a row written before this migration;
-- - `audit_events_kind_known` gains 'workflow.controlled': a run paused, resumed, stopped, aborted,
--   continued, guided or given new limits — who, from where, the run; never the guidance text.
--
-- Idempotent: the column is added only when absent, and each CHECK is dropped and added again.
--
-- Reversal plan:
--   ALTER TABLE "permission_requests" DROP COLUMN "via";
--   the CHECK of audit_events back to the list of 0042, after the 'workflow.controlled' rows are gone
--   (the trail's own DELETE floor applies).
--
-- Never edit this file once it has been applied anywhere — create the next one instead.

ALTER TABLE "permission_requests" ADD COLUMN IF NOT EXISTS "via" text;
ALTER TABLE "permission_requests" DROP CONSTRAINT IF EXISTS "permission_requests_via_known";
ALTER TABLE "permission_requests" ADD CONSTRAINT "permission_requests_via_known"
  CHECK ("via" IS NULL OR "via" IN ('rule', 'allowAll', 'readOnly', 'sessionPolicy', 'rulesOnly'));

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
    'workflow.controlled'
  ));
