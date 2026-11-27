-- The owner renaming a device reaches the trail (plan 17, B-10, D-03).
--
-- `audit_events_kind_known`
--
-- One kind added, none renamed: 'device.renamed' — the owner gave a device a label, or took it away,
-- from the browser. `details` carries the label before and after (`{ "from", "to" }`, either one
-- `null` when there was none); the reported name the app sends is never in it, and neither is
-- anything about the phone beyond what the owner typed.
--
-- Idempotent: the CHECK is replaced by the same text — run twice, it changes nothing the second
-- time. No existing row is touched.
--
-- Reversal plan:
--   ALTER TABLE "audit_events" DROP CONSTRAINT "audit_events_kind_known";
--   ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_kind_known" CHECK ("kind" IN (
--     … the list of 0031, without 'device.renamed' … ));
--   (rows of that kind must be gone first — the trail's own DELETE floor applies.)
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
    'terminal.closed'
  ));
