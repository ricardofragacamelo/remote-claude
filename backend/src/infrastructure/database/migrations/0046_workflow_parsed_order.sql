-- The structure of a version keeps the order it was written in (plan 32, B-45): `parsed` becomes
-- `json`, which keeps the text as it came, where `jsonb` reorders the keys of an object — shorter
-- first, then by bytes. The order of `steps` is the flow itself: the first step is the entry, and a
-- step with no `next` goes on to the one written after it (proposal §6.2). Read back from `jsonb`, a
-- workflow whose steps were `first`, `again`, `tell` started at `tell`. The order of `inputs` is the
-- order of the form.
--
-- A version written before this migration keeps the order `jsonb` gave it: nothing in SQL reads the
-- YAML again. Saving or importing it once more writes it in its own order.
--
-- Idempotent: the type is changed only while it is still `jsonb`.
--
-- Reversal plan:
--   ALTER TABLE "workflow_versions" ALTER COLUMN "parsed" TYPE jsonb USING "parsed"::jsonb;
--
-- Never edit this file once it has been applied anywhere — create the next one instead.

DO $$
BEGIN
  IF (
    SELECT "data_type" FROM "information_schema"."columns"
    WHERE "table_name" = 'workflow_versions' AND "column_name" = 'parsed'
  ) = 'jsonb' THEN
    ALTER TABLE "workflow_versions" ALTER COLUMN "parsed" TYPE json USING "parsed"::json;
  END IF;
END
$$;
