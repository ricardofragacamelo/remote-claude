-- The verification of the chained work (plan 34, F2).
--
-- `decisions` learns the key of its title (`title_key`, `title_params`): a decision the backend opens
-- itself — authorise the command of a verification, remedy an escalated error, the questions of the
-- preflight — carries no sentence, only a key the client translates (plan 34, D-41; AGENTS rule 2).
-- `title` keeps the key, for a client that does not know it.
--
-- `workflow_waits_kind_known` gains 'command': a step waiting for the command of a verification it
-- started, off the line of its run, so a control reaches it while the command runs (S-45).
--
-- `audit_events_kind_known` gains 'workflow.verified': every verification of a run — the command, the
-- folder, the exit code, the duration, the rule that let it run and who granted it — never its output.
--
-- Idempotent: columns only if missing; each CHECK dropped and added again with the same text.
--
-- Reversal plan:
--   ALTER TABLE "decisions" DROP COLUMN IF EXISTS "title_key", DROP COLUMN IF EXISTS "title_params";
--   the two CHECKs written again without 'command' and 'workflow.verified' (no row may hold them).
--
-- Never edit this file once it has been applied anywhere — create the next one instead.

ALTER TABLE "decisions" ADD COLUMN IF NOT EXISTS "title_key" text;
ALTER TABLE "decisions" ADD COLUMN IF NOT EXISTS "title_params" jsonb;

ALTER TABLE "workflow_waits" DROP CONSTRAINT IF EXISTS "workflow_waits_kind_known";
ALTER TABLE "workflow_waits" ADD CONSTRAINT "workflow_waits_kind_known"
  CHECK ("kind" IN ('turn', 'close', 'decision', 'time', 'capacity', 'run', 'condition', 'command'));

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
    'workflow.verified'
  ));
