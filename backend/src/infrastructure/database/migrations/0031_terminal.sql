-- The integrated terminal (plan 12, F1): a user's shell settings, and the three trail kinds.
--
-- `terminal_settings`
--
-- One row per user, written by `PUT /terminals/profiles` (B-14, B-15): the custom shell profiles
-- (`custom_profiles`, a JSON array of `{ name, path, args }` — never environment variables, D-13),
-- the default profile `terminal.open` uses without one (NULL = the account's own shell), and whether
-- shell integration is injected at spawn (D-12, on unless the user turned it off). A user who never
-- saved has no row, and reads the defaults. Not a trail: the last save wins, and `updated_at` says
-- when.
--
-- `audit_events_kind_known`
--
-- Three kinds added, none renamed (B-12, D-03): 'terminal.opened' (written before the spawn — who,
-- folder, profile, shell, connection, client kind, the socket's address), 'terminal.attached' (a
-- reattach from another connection, with the new address) and 'terminal.closed' (duration, exit code,
-- signal, reason, and a COUNT of bytes). Never a keystroke and never the output, in any kind.
--
-- Idempotent: the table and the CHECK are created only if missing or replaced by the same text — run
-- twice, it changes nothing the second time. No existing row is touched.
--
-- Reversal plan:
--   DROP TABLE IF EXISTS "terminal_settings";
--   ALTER TABLE "audit_events" DROP CONSTRAINT "audit_events_kind_known";
--   ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_kind_known" CHECK ("kind" IN (
--     … the list of 0029, without the three kinds this migration adds … ));
--   (rows of the three kinds must be gone first — the trail's own DELETE floor applies.)
--
-- Never edit this file once it has been applied anywhere — create the next one instead.

CREATE TABLE IF NOT EXISTS "terminal_settings" (
  "user_id" text PRIMARY KEY,
  "custom_profiles" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "default_profile" text,
  "shell_integration" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "terminal_settings_custom_profiles_array"
    CHECK (jsonb_typeof("custom_profiles") = 'array')
);

ALTER TABLE "audit_events" DROP CONSTRAINT IF EXISTS "audit_events_kind_known";

ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_kind_known"
  CHECK ("kind" IN (
    'device.registered',
    'device.approved',
    'device.revoked',
    'device.expired',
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
