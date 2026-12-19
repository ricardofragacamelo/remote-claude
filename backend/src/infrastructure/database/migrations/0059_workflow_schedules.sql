-- The schedule of workflows (plan 37, F3 — B-12, B-13):
--
-- `workflow_schedules`
--
-- One row per workflow whose ACTIVE version has a `schedule` trigger, written by the activation
-- (never by the version): activating such a version writes it, with the next time counted from the
-- moment of activating — activating at 09:05 never fires the 09:00 of that day (S-76); activating
-- another version writes it again; deactivating or deleting the workflow, or activating a version with
-- another trigger, removes it. `version` is the number of the active version it was computed for.
--
-- `timezone` is the zone in force: the one written, or the server's AT ACTIVATION when none was
-- (D-13). Changing the server's zone afterwards changes nothing until the next activation (S-115).
--
-- `next_fire_at` is the next time to fire, in UTC. The job (RC_WORKFLOW_SCHEDULE_TICK_MS) reads the
-- rows with `next_fire_at <= now()`; each time fires through the trigger path with the event
-- `schedule:<workflow>:<time>`, whose key in `workflow_trigger_keys` is what keeps a restart in the
-- middle of a pass from firing it twice (S-82). The row moves on by a conditional update that names
-- the `next_fire_at` and the `version` it read, so two passes never both move it (S-83).
--
-- `last_evaluated_at` is the last time the job looked at the row: every pass writes it on the rows
-- not yet due, and on a due row when it moves it on. A due time older than the boot of the backend,
-- or found on a row the job had not looked at for longer than three ticks (and a minute), passed
-- while the backend was down: it is skipped and recorded, never run late (D-05). The e2e stack
-- writes `next_fire_at` — and `last_evaluated_at` — in the past to make a time come due without
-- waiting for the clock (D-18).
--
-- `missed` is the newest 20 times that did not fire, newest first: `{ at, reason, skipped }`
-- (`backendDown`, `concurrency`, `paused`, `rate`, `workspaceBusy`). Each miss also goes to
-- the trail (`workflow.scheduleMissed`) and to the centre of notifications, kept by their own
-- retention.
--
-- `audit_events_kind_known`
--
-- One kind added, none renamed: 'workflow.scheduleMissed'.
--
-- Idempotent: the table and its index are created only if missing, the CHECK dropped and added again.
--
-- Reversal plan:
--   DROP TABLE IF EXISTS "workflow_schedules";
--   the CHECK of audit_events back to the list of 0057, after the kind's rows are gone (the trail's
--   own DELETE floor applies).
--
-- Never edit this file once it has been applied anywhere — create the next one instead.

CREATE TABLE IF NOT EXISTS "workflow_schedules" (
  "workflow_id" text PRIMARY KEY REFERENCES "workflows" ("id") ON DELETE CASCADE,
  "user_id" text NOT NULL,
  "version" integer NOT NULL,
  "cron" text NOT NULL,
  "timezone" text NOT NULL,
  "next_fire_at" timestamp with time zone NOT NULL,
  "last_fired_at" timestamp with time zone,
  "last_evaluated_at" timestamp with time zone NOT NULL,
  "missed" jsonb NOT NULL DEFAULT '[]'::jsonb,
  CONSTRAINT "workflow_schedules_version_positive" CHECK ("version" >= 1),
  CONSTRAINT "workflow_schedules_cron_length" CHECK (char_length("cron") BETWEEN 9 AND 200),
  CONSTRAINT "workflow_schedules_timezone_length" CHECK (char_length("timezone") BETWEEN 1 AND 64),
  CONSTRAINT "workflow_schedules_missed_bounded"
    CHECK (jsonb_typeof("missed") = 'array' AND jsonb_array_length("missed") <= 20)
);

CREATE INDEX IF NOT EXISTS "workflow_schedules_next_fire_at_idx"
  ON "workflow_schedules" ("next_fire_at");

CREATE INDEX IF NOT EXISTS "workflow_schedules_user_id_idx" ON "workflow_schedules" ("user_id");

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
    'installationSetting.reset',
    'mail.testSent',
    'workflow.delivered',
    'workflow.scheduleMissed'
  ));
