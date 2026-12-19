-- Data, test and run in the editor of a workflow (plan 42, F1–F2 — B-05, B-07):
--
-- `workflow_test_cases`
--
-- The test cases of a workflow (D-04): a name, the inputs, the answers given (`choices`, the branches
-- and the values of the dry-run), the steps that fail in the simulation (`failures`), the step the
-- test begins at (`from_step`) and, optionally, the way it should go (`expected_path`, the names of
-- the steps in order). Of the workflow, never of a version: saving a version keeps them. The owner's
-- only (`user_id`); deleting the workflow deletes them. The unique `(workflow_id, name)` is what makes
-- two tabs creating the same name at once one that passes and one that gets `409` (S-39). The ceiling
-- of 50 per workflow is the use case's, counted in the same transaction that inserts.
--
-- `workflow_run_steps.agent`
--
-- The agent a step's session opened with (D-16, ADR-034): `{ engine, model, effort }`, each the one
-- in force — the step's own, the one inherited from the top on the same engine, or the configured
-- default —, written when the session opens. NULL on a step with no session and on every step
-- written before this migration: the statistics count those as an unknown agent (S-135).
--
-- `workflow_runs_stats_idx`
--
-- The statistics by step read the last N finished native runs of a workflow (D-06): the partial index
-- on `(workflow_id, finished_at DESC)` over those rows is what keeps that read to the rows it counts
-- (S-50). The steps of each are reached by the primary key of `workflow_run_steps`.
--
-- The history of activations needs nothing new: `workflow_activations` exists since 0041, written on
-- every activation and deactivation (D-17).
--
-- Idempotent: the table, the column and the indexes are created only if missing.
--
-- Reversal plan:
--   DROP TABLE IF EXISTS "workflow_test_cases";
--   ALTER TABLE "workflow_run_steps" DROP COLUMN IF EXISTS "agent";
--   DROP INDEX IF EXISTS "workflow_runs_stats_idx";
--
-- Never edit this file once it has been applied anywhere — create the next one instead.

CREATE TABLE IF NOT EXISTS "workflow_test_cases" (
  "id" text PRIMARY KEY,
  "workflow_id" text NOT NULL REFERENCES "workflows" ("id") ON DELETE CASCADE,
  "user_id" text NOT NULL,
  "name" text NOT NULL,
  "inputs" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "choices" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "failures" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "from_step" text,
  "expected_path" jsonb,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  CONSTRAINT "workflow_test_cases_name_length" CHECK (char_length("name") BETWEEN 1 AND 80),
  CONSTRAINT "workflow_test_cases_inputs_object" CHECK (jsonb_typeof("inputs") = 'object'),
  CONSTRAINT "workflow_test_cases_choices_array" CHECK (jsonb_typeof("choices") = 'array'),
  CONSTRAINT "workflow_test_cases_failures_array" CHECK (jsonb_typeof("failures") = 'array'),
  CONSTRAINT "workflow_test_cases_expected_path_array"
    CHECK ("expected_path" IS NULL OR jsonb_typeof("expected_path") = 'array')
);

CREATE UNIQUE INDEX IF NOT EXISTS "workflow_test_cases_workflow_name_key"
  ON "workflow_test_cases" ("workflow_id", "name");

ALTER TABLE "workflow_run_steps" ADD COLUMN IF NOT EXISTS "agent" jsonb;

CREATE INDEX IF NOT EXISTS "workflow_runs_stats_idx"
  ON "workflow_runs" ("workflow_id", "finished_at" DESC)
  WHERE "origin" = 'native' AND "finished_at" IS NOT NULL;
