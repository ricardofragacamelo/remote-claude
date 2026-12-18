-- The mail of workflows (plan 37, F1 — B-04, B-06, B-07):
--
-- `user_mail_addresses`
--
-- One row per user: the address the identity provider verified in the user's most recent token
-- (`iat`), the one destination of their mail (D-07). Written only when it changes — the backend keeps
-- what it last wrote in memory. `last_seen_at` is the `iat` of the token that recorded it, so two
-- requests racing with different addresses end with the newer one (S-08). `last_test_at` is when the
-- user last sent themselves a test mail (B-07, `GET /mail/status`). The address is never a key and
-- never authorises anything.
--
-- `workflow_deliveries`
--
-- One row per delivery of an `email.send` — and, in F2, of a `webhook.call` —, unique by the key of
-- proposal §20: the run, the batch, the step, the visit and the channel. Written `sending` BEFORE the
-- call, with the `Message-ID` (or the `Idempotency-Key`) it carries in `reference`; `sent` or `failed`
-- after. A row found `sending` by another process is an uncertain delivery: it is sent again ONCE with
-- the same reference, and `resend_count` 0 -> 1 is the conditional update that lets only one process
-- do it (D-16, S-127). `claimed_by` is the process that holds it. No subject, no body, no address.
--
-- `workflow_activations.locale`
--
-- The language of whoever activated the version (D-28): what a run nobody started by hand writes its
-- generated text in (D-21). NULL for activations before this migration — and then `en`.
--
-- `audit_events_kind_known`
--
-- Two kinds added, none renamed: 'mail.testSent' and 'workflow.delivered'.
--
-- Idempotent: the tables are created only if missing, the column added only if missing, and the
-- CHECK dropped and added again.
--
-- Reversal plan:
--   DROP TABLE IF EXISTS "workflow_deliveries"; DROP TABLE IF EXISTS "user_mail_addresses";
--   ALTER TABLE "workflow_activations" DROP COLUMN IF EXISTS "locale";
--   the CHECK of audit_events back to the list of 0056, after the two kinds' rows are gone (the
--   trail's own DELETE floor applies).
--
-- Never edit this file once it has been applied anywhere — create the next one instead.

CREATE TABLE IF NOT EXISTS "user_mail_addresses" (
  "user_id" text PRIMARY KEY,
  "address" text NOT NULL,
  "verified_by" text NOT NULL DEFAULT 'identity-provider',
  "first_seen_at" timestamp with time zone NOT NULL,
  "last_seen_at" timestamp with time zone NOT NULL,
  "last_test_at" timestamp with time zone,
  CONSTRAINT "user_mail_addresses_address_length" CHECK (char_length("address") BETWEEN 3 AND 320),
  CONSTRAINT "user_mail_addresses_verified_by_known" CHECK ("verified_by" IN ('identity-provider'))
);

CREATE TABLE IF NOT EXISTS "workflow_deliveries" (
  "id" text PRIMARY KEY,
  "run_id" text NOT NULL REFERENCES "workflow_runs" ("id") ON DELETE CASCADE,
  "item" integer,
  "step" text NOT NULL,
  "visit" integer NOT NULL,
  "channel" text NOT NULL,
  "reference" text NOT NULL,
  "status" text NOT NULL,
  "outcome" text,
  "attempts" integer NOT NULL DEFAULT 0,
  "resend_count" integer NOT NULL DEFAULT 0,
  "claimed_by" text NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  CONSTRAINT "workflow_deliveries_key" UNIQUE NULLS NOT DISTINCT ("run_id", "item", "step", "visit", "channel"),
  CONSTRAINT "workflow_deliveries_channel_known" CHECK ("channel" IN ('mail', 'webhook')),
  CONSTRAINT "workflow_deliveries_status_known" CHECK ("status" IN ('sending', 'sent', 'failed')),
  CONSTRAINT "workflow_deliveries_resend_once" CHECK ("resend_count" BETWEEN 0 AND 1),
  CONSTRAINT "workflow_deliveries_visit_positive" CHECK ("visit" >= 1)
);

ALTER TABLE "workflow_activations" ADD COLUMN IF NOT EXISTS "locale" text;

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
    'workflow.delivered'
  ));
