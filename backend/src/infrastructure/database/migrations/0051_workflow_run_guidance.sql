-- What a person told the next batch of a run (plan 34, B-17): `POST …/guidance` with
-- `target: nextItem` keeps it here until the next batch starts, when it goes into the prompt of its
-- first step once, and is cleared. `NULL` when nothing waits.
--
-- Idempotent: the column is added only when absent.
--
-- Reversal plan:
--   ALTER TABLE "workflow_runs" DROP COLUMN IF EXISTS "next_guidance";
--
-- Never edit this file once it has been applied anywhere — create the next one instead.

ALTER TABLE "workflow_runs" ADD COLUMN IF NOT EXISTS "next_guidance" text;
