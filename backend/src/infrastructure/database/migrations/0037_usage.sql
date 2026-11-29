-- Usage and cost (plan 16, B-04): what each turn used and cost, the user's budgets and the alerts
-- they raised, the user's settings for reading it, and — in the Claude extension — the last reading
-- of each rate-limit window of the account.
--
-- Numbers, never text: no column holds a prompt, a message or a result. The only strings are ids,
-- paths, names of models and the closed vocabularies each CHECK spells (S-03). The transcript is
-- still never persisted (docs/architecture/backend/05-persistence.md).
--
-- Money is `numeric(20,9)` — nano-dollars, exactly (D-03): the domain holds a `bigint` of
-- nano-dollars and converts the SDK's float once, at the edge.
--
-- `usage_turns`             one row per turn of a session opened here, keyed by the turn's own id,
--                           so a turn delivered twice leaves one row (S-27). `cost_basis` says how
--                           far the cost is to be trusted; `engine_baseline` is opaque to the core —
--                           the numbers the engine's adapter needs to continue counting a
--                           conversation resumed in place (D-02).
-- `usage_turn_models`       the same turn, by model, in the canonical categories of the `usage` of
--                           plan 28 — each nullable: a category the engine does not report is null,
--                           never zero.
-- `usage_settings`          the time zone of the user's periods (D-05) and an optional manual rate
--                           to another currency, with the day it was informed (D-04).
-- `usage_budgets`           the budgets, by user or by folder, by day or by month, soft-deleted so
--                           a deletion can be undone (D-15, B-24); one live budget per scope and
--                           period.
-- `usage_budget_alerts`     one row per budget, period and threshold crossed — the unique key is
--                           what makes an alert happen once, even with two sessions crossing it at
--                           the same instant (S-99). Seen is a column of the alert: an alert is its
--                           owner's alone, so seen anywhere is seen everywhere (S-109).
-- `claude_rate_limits`      the Claude extension's own table, under its prefix: the latest reading
--                           of each window of the account, so a restart does not forget it (D-09).
--
-- `audit_events_kind_known` gains the three changes of a budget (D-13):
--   'usage.budgetCreated', 'usage.budgetUpdated', 'usage.budgetDeleted'. `details`: scope, folder,
--   period, unit, limit before and after, mode — never anything a conversation said.
--
-- Idempotent: every table and index is created only if missing, the CHECK of the trail is replaced
-- by the same text — run twice, it changes nothing the second time.
--
-- Reversal plan:
--   DROP TABLE IF EXISTS "usage_budget_alerts";
--   DROP TABLE IF EXISTS "usage_budgets";
--   DROP TABLE IF EXISTS "usage_turn_models";
--   DROP TABLE IF EXISTS "usage_turns";
--   DROP TABLE IF EXISTS "usage_settings";
--   DROP TABLE IF EXISTS "claude_rate_limits";
--   ALTER TABLE "audit_events" DROP CONSTRAINT "audit_events_kind_known";
--   ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_kind_known" CHECK ("kind" IN (
--     … the list of 0036, without the three 'usage.*' kinds … ));
--   (rows of those kinds must be gone first — the trail's own DELETE floor applies.)
--
-- Never edit this file once it has been applied anywhere — create the next one instead.

CREATE TABLE IF NOT EXISTS "usage_turns" (
  "turn_id" text PRIMARY KEY,
  "user_id" text NOT NULL,
  "session_id" text NOT NULL,
  "engine" text NOT NULL,
  "conversation_id" text NOT NULL,
  "workspace_path" text NOT NULL,
  "completed_at" timestamptz NOT NULL,
  "duration_ms" integer NOT NULL,
  "duration_api_ms" integer,
  "num_turns" integer,
  "outcome" text NOT NULL,
  "cost_usd" numeric(20, 9),
  "cost_basis" text NOT NULL,
  "engine_baseline" jsonb,
  "recorded_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "usage_turns_outcome_known"
    CHECK ("outcome" IN ('completed', 'failed', 'limitReached', 'budgetExceeded', 'cancelled')),
  CONSTRAINT "usage_turns_cost_basis_known"
    CHECK ("cost_basis" IN ('exact', 'reset', 'zeroed', 'baselineUnknown')),
  CONSTRAINT "usage_turns_cost_not_negative" CHECK ("cost_usd" IS NULL OR "cost_usd" >= 0),
  CONSTRAINT "usage_turns_duration_not_negative" CHECK ("duration_ms" >= 0)
);

-- The summary, the series and the breakdown of one user over a period.
CREATE INDEX IF NOT EXISTS "usage_turns_user_completed_idx"
  ON "usage_turns" ("user_id", "completed_at");
-- The same, filtered by folder.
CREATE INDEX IF NOT EXISTS "usage_turns_user_workspace_completed_idx"
  ON "usage_turns" ("user_id", "workspace_path", "completed_at");
-- The detail of one session.
CREATE INDEX IF NOT EXISTS "usage_turns_session_idx" ON "usage_turns" ("session_id");
-- The detail of one conversation, and the baseline of its last turn when it is resumed in place.
CREATE INDEX IF NOT EXISTS "usage_turns_conversation_completed_idx"
  ON "usage_turns" ("engine", "conversation_id", "completed_at");

CREATE TABLE IF NOT EXISTS "usage_turn_models" (
  "turn_id" text NOT NULL REFERENCES "usage_turns" ("turn_id") ON DELETE CASCADE,
  "model" text NOT NULL,
  "canonical_model" text,
  "tokens_input" bigint,
  "tokens_output" bigint,
  "tokens_cache_read" bigint,
  "tokens_cache_write" bigint,
  "tokens_reasoning" bigint,
  "web_searches" bigint,
  "cost_usd" numeric(20, 9),
  "price_basis" text,
  CONSTRAINT "usage_turn_models_pkey" PRIMARY KEY ("turn_id", "model"),
  CONSTRAINT "usage_turn_models_price_basis_known"
    CHECK ("price_basis" IS NULL OR "price_basis" IN ('list', 'managed', 'unknown')),
  CONSTRAINT "usage_turn_models_counts_not_negative" CHECK (
    coalesce("tokens_input", 0) >= 0 AND coalesce("tokens_output", 0) >= 0
    AND coalesce("tokens_cache_read", 0) >= 0 AND coalesce("tokens_cache_write", 0) >= 0
    AND coalesce("tokens_reasoning", 0) >= 0 AND coalesce("web_searches", 0) >= 0
  ),
  CONSTRAINT "usage_turn_models_cost_not_negative" CHECK ("cost_usd" IS NULL OR "cost_usd" >= 0)
);

CREATE TABLE IF NOT EXISTS "usage_settings" (
  "user_id" text PRIMARY KEY,
  "time_zone" text NOT NULL,
  "rate_currency" text,
  "rate_value" numeric(20, 6),
  "rate_informed_on" date,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "usage_settings_rate_whole" CHECK (
    ("rate_currency" IS NULL AND "rate_value" IS NULL AND "rate_informed_on" IS NULL)
    OR ("rate_currency" IS NOT NULL AND "rate_value" > 0 AND "rate_informed_on" IS NOT NULL)
  )
);

CREATE TABLE IF NOT EXISTS "usage_budgets" (
  "id" text PRIMARY KEY,
  "user_id" text NOT NULL,
  "scope" text NOT NULL,
  "folder" text,
  "period" text NOT NULL,
  "unit" text NOT NULL,
  "limit_value" numeric(20, 9) NOT NULL,
  "thresholds" smallint[] NOT NULL,
  "mode" text NOT NULL,
  "push" boolean NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "deleted_at" timestamptz,
  CONSTRAINT "usage_budgets_scope_known" CHECK ("scope" IN ('user', 'folder')),
  CONSTRAINT "usage_budgets_folder_of_scope" CHECK (("scope" = 'folder') = ("folder" IS NOT NULL)),
  CONSTRAINT "usage_budgets_period_known" CHECK ("period" IN ('day', 'month')),
  CONSTRAINT "usage_budgets_unit_known" CHECK ("unit" IN ('usd', 'tokens')),
  CONSTRAINT "usage_budgets_mode_known" CHECK ("mode" IN ('notify', 'block')),
  CONSTRAINT "usage_budgets_limit_positive" CHECK ("limit_value" > 0)
);

-- One live budget per scope and period — a deleted one does not count.
CREATE UNIQUE INDEX IF NOT EXISTS "usage_budgets_live_scope_key"
  ON "usage_budgets" ("user_id", "scope", coalesce("folder", ''), "period")
  WHERE "deleted_at" IS NULL;

CREATE TABLE IF NOT EXISTS "usage_budget_alerts" (
  "id" text PRIMARY KEY,
  "budget_id" text NOT NULL REFERENCES "usage_budgets" ("id") ON DELETE CASCADE,
  "user_id" text NOT NULL,
  "period_start" timestamptz NOT NULL,
  "threshold" smallint NOT NULL,
  "spent" numeric(20, 9) NOT NULL,
  "limit_value" numeric(20, 9) NOT NULL,
  "created_at" timestamptz NOT NULL,
  "seen_at" timestamptz,
  CONSTRAINT "usage_budget_alerts_threshold_range" CHECK ("threshold" BETWEEN 1 AND 100)
);

CREATE UNIQUE INDEX IF NOT EXISTS "usage_budget_alerts_once_key"
  ON "usage_budget_alerts" ("budget_id", "period_start", "threshold");
CREATE INDEX IF NOT EXISTS "usage_budget_alerts_user_created_idx"
  ON "usage_budget_alerts" ("user_id", "created_at");

CREATE TABLE IF NOT EXISTS "claude_rate_limits" (
  "kind" text PRIMARY KEY,
  "status" text NOT NULL,
  "utilization_percent" smallint,
  "resets_at" timestamptz,
  "observed_at" timestamptz NOT NULL,
  "display_name" text,
  CONSTRAINT "claude_rate_limits_status_known"
    CHECK ("status" IN ('allowed', 'allowedWarning', 'rejected')),
  CONSTRAINT "claude_rate_limits_utilization_range"
    CHECK ("utilization_percent" IS NULL OR "utilization_percent" BETWEEN 0 AND 100)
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
    'usage.budgetDeleted'
  ));
