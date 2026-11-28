-- The facts of the logs and diagnostics reach the trail (plan 18, B-06).
--
-- `audit_events_kind_known`
--
-- Two kinds added, none renamed:
--   'diagnostics.logLevelChanged' — an operator raised the backend's level in execution, or put it
--     back (D-06). `details`: `from`, `to` and whether it was a return (`{ "from": "info",
--     "to": "debug" }`). No deadline exists to record: the level stays until it is put back or the
--     process restarts.
--   'diagnostics.logsExported' — an operator took a cut of the backend's log off the machine as a
--     file (D-07): the only way the log of every user leaves it. `details`: the filter, without
--     the text of the search, the count and whether it was cut at the ceiling. Never a line.
--
-- The kind of the Claude extension's active probe, 'engine.diagnosticsProbed' (D-14, D-17), is
-- already in the CHECK since the neutral kinds of plan 28 (0025): it is kept, not added again.
--
-- Idempotent: the CHECK is replaced by the same text — run twice, it changes nothing the second
-- time. No existing row is touched.
--
-- Reversal plan:
--   ALTER TABLE "audit_events" DROP CONSTRAINT "audit_events_kind_known";
--   ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_kind_known" CHECK ("kind" IN (
--     … the list of 0034, without the two 'diagnostics.*' kinds … ));
--   (rows of those kinds must be gone first — the trail's own DELETE floor applies.)
--
-- Never edit this file once it has been applied anywhere — create the next one instead.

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
    'diagnostics.logsExported'
  ));
