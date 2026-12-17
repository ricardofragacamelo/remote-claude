-- The configuration of the installation on the screen (ADR-033):
--
-- `installation_settings`
--
-- One row per variable of the environment the screen changed — never one the environment alone
-- sets. The row wins over the environment while it exists; restoring the default deletes it, and the
-- environment applies again. A stored '' is a value ("none", for a ceiling), not the absence of one.
-- `revision` changes on every write: it is what an `If-Match` names. The backend reads every row at
-- boot, before it builds its configuration, and drops — with a warning — a row the validator refuses.
--
-- `audit_events_kind_known`
--
-- Two kinds added, none renamed: 'installationSetting.changed' and 'installationSetting.reset' — the
-- variable, its class, the value before and after. Never a secret: a secret is set by the environment
-- alone, and never reaches this table.
--
-- Idempotent: the table is created only if missing, and the CHECK dropped and added again.
--
-- Reversal plan:
--   DROP TABLE IF EXISTS "installation_settings";
--   the CHECK of audit_events back to the list of 0055, after the two kinds' rows are gone (the
--   trail's own DELETE floor applies).
--
-- Never edit this file once it has been applied anywhere — create the next one instead.

CREATE TABLE IF NOT EXISTS "installation_settings" (
  "key" text PRIMARY KEY,
  "value" text NOT NULL,
  "revision" text NOT NULL,
  "updated_by" text NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "installation_settings_key_shape" CHECK ("key" ~ '^[A-Z][A-Z0-9_]*$'),
  CONSTRAINT "installation_settings_value_length" CHECK (char_length("value") <= 4096)
);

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
    'workflow.builderClosed',
    'installationSetting.changed',
    'installationSetting.reset'
  ));
