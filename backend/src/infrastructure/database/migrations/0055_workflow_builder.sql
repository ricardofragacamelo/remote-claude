-- The workflow assistant of the editor (plan 38, ADR-032):
--
-- - `session_origins_origin_kind_known` gains 'builder': the session of the assistant keeps the kind
--   only — no run, no batch, depth 0;
-- - `audit_events_kind_known` gains 'workflow.builderOpened', 'workflow.builderProposed' and
--   'workflow.builderClosed': the workflow, the folder, the rounds and whether the proposal passed —
--   never a request nor a text.
--
-- The conversation itself lives in memory and has no table.
--
-- Idempotent: each CHECK dropped and added again.
--
-- Reversal plan:
--   the CHECK of `session_origins` back to ('human', 'workflow'), after the 'builder' rows are gone;
--   the CHECK of audit_events back to the list of 0054, after the three kinds' rows are gone (the
--   trail's own DELETE floor applies).
--
-- Never edit this file once it has been applied anywhere — create the next one instead.

ALTER TABLE "session_origins" DROP CONSTRAINT IF EXISTS "session_origins_origin_kind_known";
ALTER TABLE "session_origins" ADD CONSTRAINT "session_origins_origin_kind_known"
  CHECK ("origin_kind" IN ('human', 'workflow', 'builder'));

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
    'permission.handedOver',
    'workflow.builderOpened',
    'workflow.builderProposed',
    'workflow.builderClosed'
  ));
