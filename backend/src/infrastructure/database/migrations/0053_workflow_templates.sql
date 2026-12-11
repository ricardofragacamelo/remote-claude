-- The models of the product (plan 34, F6).
--
-- `workflows.template` names the model a workflow carries the runs of: each user has, for each model
-- they ran, one workflow of their own that the screens never list — never activated, a version for
-- each text of the model a run was started with —, so a run of a model is a run like any other: the
-- admission counts it, its trigger key keeps a request from running twice, a remediation reads its
-- version. `NULL` for every workflow a person wrote or customised.
--
-- Idempotent: the column and the index only if missing.
--
-- Reversal plan:
--   DROP INDEX IF EXISTS "workflows_template_key";
--   ALTER TABLE "workflows" DROP COLUMN IF EXISTS "template";
--
-- Never edit this file once it has been applied anywhere — create the next one instead.

ALTER TABLE "workflows" ADD COLUMN IF NOT EXISTS "template" text;

CREATE UNIQUE INDEX IF NOT EXISTS "workflows_template_key"
  ON "workflows" ("user_id", "template")
  WHERE "template" IS NOT NULL AND "deleted_at" IS NULL;
