-- The loose versions of imported runs (plan 33, B-15): a version with no workflow — the one an
-- imported run ran, when the user has none with the same text — is written once per user and hash.
-- `(created_by, content_hash)` is unique among those with `workflow_id IS NULL`, so two imports of
-- packages of the same version at the same instant write one (S-94): the second insert does nothing
-- and reads the first.
--
-- Idempotent: the index is created only if missing.
--
-- Reversal plan:
--   DROP INDEX IF EXISTS "workflow_versions_loose_key";
--
-- Never edit this file once it has been applied anywhere — create the next one instead.

CREATE UNIQUE INDEX IF NOT EXISTS "workflow_versions_loose_key"
  ON "workflow_versions" ("created_by", "content_hash") WHERE "workflow_id" IS NULL;
