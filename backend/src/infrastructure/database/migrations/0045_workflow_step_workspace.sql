-- The folder a session of a step runs in (plan 32, B-38): what opens it in the panel of its folder
-- from the panel of the run ("Watch"). A path the allowlist already let the session open; `NULL`
-- for a step without a session, and for one written before this migration.
--
-- Idempotent: the column is added only when absent.
--
-- Reversal plan:
--   ALTER TABLE "workflow_run_steps" DROP COLUMN "session_workspace";
--
-- Never edit this file once it has been applied anywhere — create the next one instead.

ALTER TABLE "workflow_run_steps" ADD COLUMN IF NOT EXISTS "session_workspace" text;
