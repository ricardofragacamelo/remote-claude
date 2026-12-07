-- The workflows of sessions (plan 32, B-11, ADR-027): the definitions, their versions and
-- activations, the runs and their timeline, and what the engine keeps between transitions.
--
-- A version is never updated: saving writes the next number, in a transaction that locks the row of
-- the workflow (S-50). `source` is the YAML exactly as it came — comments, order and layout included
-- (S-08); `parsed` is the structure it says, so the engine never reads YAML again. A version with no
-- workflow is the loose one a run imported by plan 33 keeps (`workflow_id` NULL).
--
-- A transition of a run is one transaction that writes the state, the position, the cost, the entry of
-- the timeline and, when there is one, the wait and the remediation (S-53); `row_version` is what lets
-- two of them race and only one pass (S-56). The key of a trigger is written in the same transaction
-- that creates the run: `(workflow_id, event_id)` unique is what makes a trigger idempotent (S-57).
--
-- `workflow_run_logs` is born empty: plan 34 writes it, plan 33 reads it (32 · D-14).
-- `workflow_held_triggers` is the queue of the global switch (32 · D-18).
-- `session_origins` learns who opened a session — a person or a run — and how deep the chain is (B-16).
--
-- There is no table of users (the identity is the provider's subject), so nothing cascades from one;
-- deleting a workflow removes its versions and activations, deleting a run its timeline (32 · D-38).
--
-- Reversal plan:
--   DROP TABLE IF EXISTS "workflow_held_triggers", "workflow_settings", "workflow_run_logs",
--     "workflow_waits", "workflow_trigger_keys", "workflow_run_decisions", "workflow_remediations",
--     "workflow_run_steps", "workflow_runs", "workflow_activations", "workflow_versions", "workflows";
--   ALTER TABLE "session_origins" DROP COLUMN "origin_kind", "workflow_run_id", "item_index", "depth".
--
-- Never edit this file once it has been applied anywhere — create the next one instead.

CREATE TABLE IF NOT EXISTS "workflows" (
  "id" text PRIMARY KEY,
  "user_id" text NOT NULL,
  "name" text NOT NULL,
  "active_version" integer,
  "created_at" timestamptz NOT NULL,
  "updated_at" timestamptz NOT NULL,
  "deleted_at" timestamptz
);
CREATE INDEX IF NOT EXISTS "workflows_user_id_idx"
  ON "workflows" ("user_id", "updated_at" DESC) WHERE "deleted_at" IS NULL;

CREATE TABLE IF NOT EXISTS "workflow_versions" (
  "id" text PRIMARY KEY,
  "workflow_id" text REFERENCES "workflows" ("id") ON DELETE CASCADE,
  "number" integer NOT NULL,
  "source" text NOT NULL,
  "content_hash" text NOT NULL,
  "format" text NOT NULL,
  "parsed" jsonb,
  "valid" boolean NOT NULL,
  "errors" jsonb NOT NULL,
  "warnings" jsonb NOT NULL,
  "origin" text NOT NULL,
  "imported_file_name" text,
  "created_at" timestamptz NOT NULL,
  "created_by" text NOT NULL,
  CONSTRAINT "workflow_versions_number_positive" CHECK ("number" >= 1),
  CONSTRAINT "workflow_versions_origin_known"
    CHECK ("origin" IN ('editor', 'import', 'template', 'restore'))
);
CREATE UNIQUE INDEX IF NOT EXISTS "workflow_versions_workflow_id_number_key"
  ON "workflow_versions" ("workflow_id", "number");

CREATE TABLE IF NOT EXISTS "workflow_activations" (
  "id" text PRIMARY KEY,
  "workflow_id" text NOT NULL REFERENCES "workflows" ("id") ON DELETE CASCADE,
  "version" integer NOT NULL,
  "content_hash" text NOT NULL,
  "activated_at" timestamptz NOT NULL,
  "activated_by" text NOT NULL,
  "deactivated_at" timestamptz,
  "deactivated_by" text,
  "reason" text
);
CREATE INDEX IF NOT EXISTS "workflow_activations_workflow_id_idx"
  ON "workflow_activations" ("workflow_id", "activated_at" DESC);

CREATE TABLE IF NOT EXISTS "workflow_runs" (
  "id" text PRIMARY KEY,
  "user_id" text NOT NULL,
  "workflow_id" text REFERENCES "workflows" ("id") ON DELETE SET NULL,
  "version_id" text NOT NULL REFERENCES "workflow_versions" ("id"),
  "version" integer NOT NULL,
  "workflow_name" text NOT NULL,
  "origin" text NOT NULL,
  "trigger" jsonb NOT NULL,
  "inputs" jsonb NOT NULL,
  "status" text NOT NULL,
  "position" jsonb,
  "depth" integer NOT NULL,
  "parent_run_id" text,
  "limits" jsonb NOT NULL,
  "cost_amount" numeric(20, 9) NOT NULL DEFAULT 0,
  "cost_unit" text NOT NULL,
  "sessions" integer NOT NULL DEFAULT 0,
  "summary" text,
  "locale" text,
  "created_at" timestamptz NOT NULL,
  "started_at" timestamptz,
  "finished_at" timestamptz,
  "row_version" integer NOT NULL DEFAULT 1,
  CONSTRAINT "workflow_runs_status_known" CHECK ("status" IN (
    'queued', 'running', 'waiting', 'paused', 'succeeded', 'failed', 'stopped', 'interrupted')),
  CONSTRAINT "workflow_runs_origin_known" CHECK ("origin" IN ('native', 'imported')),
  CONSTRAINT "workflow_runs_depth_range" CHECK ("depth" >= 0)
);
CREATE INDEX IF NOT EXISTS "workflow_runs_user_id_idx"
  ON "workflow_runs" ("user_id", "created_at" DESC, "id" DESC);
CREATE INDEX IF NOT EXISTS "workflow_runs_workflow_id_idx"
  ON "workflow_runs" ("workflow_id", "status");
CREATE INDEX IF NOT EXISTS "workflow_runs_active_idx"
  ON "workflow_runs" ("status")
  WHERE "status" IN ('queued', 'running', 'waiting', 'paused', 'interrupted');

CREATE TABLE IF NOT EXISTS "workflow_run_steps" (
  "run_id" text NOT NULL REFERENCES "workflow_runs" ("id") ON DELETE CASCADE,
  "seq" integer NOT NULL,
  "step" text NOT NULL,
  "action" text NOT NULL,
  "item_index" integer,
  "item_value" text,
  "visit" integer NOT NULL,
  "attempt" integer NOT NULL,
  "status" text NOT NULL,
  "started_at" timestamptz,
  "finished_at" timestamptz,
  "cost_amount" numeric(20, 9),
  "session_id" text,
  "conversation" jsonb,
  "session_title" text,
  "prompt" text,
  "output" jsonb,
  "error" jsonb,
  "guidance" text,
  "waiting_for" text,
  PRIMARY KEY ("run_id", "seq"),
  CONSTRAINT "workflow_run_steps_status_known" CHECK ("status" IN (
    'pending', 'running', 'waiting', 'succeeded', 'failed', 'skipped', 'cancelled')),
  CONSTRAINT "workflow_run_steps_seq_positive" CHECK ("seq" >= 1)
);
CREATE INDEX IF NOT EXISTS "workflow_run_steps_session_id_idx"
  ON "workflow_run_steps" ("session_id") WHERE "session_id" IS NOT NULL;

CREATE TABLE IF NOT EXISTS "workflow_remediations" (
  "id" text PRIMARY KEY,
  "run_id" text NOT NULL REFERENCES "workflow_runs" ("id") ON DELETE CASCADE,
  "error_seq" integer,
  "action" text NOT NULL,
  "text" text,
  "by" text NOT NULL,
  "from" text,
  "at" timestamptz NOT NULL,
  "outcome" text,
  CONSTRAINT "workflow_remediations_outcome_known"
    CHECK ("outcome" IS NULL OR "outcome" IN ('applied', 'succeeded', 'failed'))
);
CREATE INDEX IF NOT EXISTS "workflow_remediations_run_id_idx"
  ON "workflow_remediations" ("run_id", "at");

CREATE TABLE IF NOT EXISTS "workflow_run_decisions" (
  "decision_id" text PRIMARY KEY,
  "run_id" text NOT NULL REFERENCES "workflow_runs" ("id") ON DELETE CASCADE,
  "step_seq" integer NOT NULL,
  "step" text NOT NULL,
  "item_index" integer
);
CREATE INDEX IF NOT EXISTS "workflow_run_decisions_run_id_idx"
  ON "workflow_run_decisions" ("run_id");

CREATE TABLE IF NOT EXISTS "workflow_trigger_keys" (
  "workflow_id" text NOT NULL,
  "event_id" text NOT NULL,
  "run_id" text NOT NULL REFERENCES "workflow_runs" ("id") ON DELETE CASCADE,
  "created_at" timestamptz NOT NULL,
  PRIMARY KEY ("workflow_id", "event_id")
);

CREATE TABLE IF NOT EXISTS "workflow_waits" (
  "run_id" text PRIMARY KEY REFERENCES "workflow_runs" ("id") ON DELETE CASCADE,
  "kind" text NOT NULL,
  "reference" text,
  "until" timestamptz,
  CONSTRAINT "workflow_waits_kind_known"
    CHECK ("kind" IN ('turn', 'close', 'decision', 'time', 'capacity', 'run', 'condition'))
);
CREATE INDEX IF NOT EXISTS "workflow_waits_until_idx"
  ON "workflow_waits" ("until") WHERE "until" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "workflow_waits_reference_idx"
  ON "workflow_waits" ("kind", "reference") WHERE "reference" IS NOT NULL;

CREATE TABLE IF NOT EXISTS "workflow_run_logs" (
  "run_id" text NOT NULL REFERENCES "workflow_runs" ("id") ON DELETE CASCADE,
  "name" text NOT NULL,
  "content" bytea NOT NULL,
  "original_size" integer NOT NULL,
  "truncated" boolean NOT NULL,
  PRIMARY KEY ("run_id", "name")
);

CREATE TABLE IF NOT EXISTS "workflow_settings" (
  "user_id" text PRIMARY KEY,
  "paused" boolean NOT NULL,
  "updated_at" timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS "workflow_held_triggers" (
  "id" text PRIMARY KEY,
  "user_id" text NOT NULL,
  "workflow_id" text NOT NULL REFERENCES "workflows" ("id") ON DELETE CASCADE,
  "event_id" text NOT NULL,
  "fact" jsonb NOT NULL,
  "manual" jsonb,
  "received_at" timestamptz NOT NULL,
  "expires_at" timestamptz NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "workflow_held_triggers_workflow_id_event_id_key"
  ON "workflow_held_triggers" ("workflow_id", "event_id");
CREATE INDEX IF NOT EXISTS "workflow_held_triggers_user_id_idx"
  ON "workflow_held_triggers" ("user_id", "received_at");

ALTER TABLE "session_origins" ADD COLUMN IF NOT EXISTS "origin_kind" text NOT NULL DEFAULT 'human';
ALTER TABLE "session_origins" ADD COLUMN IF NOT EXISTS "workflow_run_id" text;
ALTER TABLE "session_origins" ADD COLUMN IF NOT EXISTS "item_index" integer;
ALTER TABLE "session_origins" ADD COLUMN IF NOT EXISTS "depth" integer NOT NULL DEFAULT 0;
ALTER TABLE "session_origins" DROP CONSTRAINT IF EXISTS "session_origins_origin_kind_known";
ALTER TABLE "session_origins" ADD CONSTRAINT "session_origins_origin_kind_known"
  CHECK ("origin_kind" IN ('human', 'workflow'));
