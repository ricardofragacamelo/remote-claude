-- The saved views of the trail (plan 14, B-23, D-10).
--
-- `audit_saved_views`  one row per view: a name and the search of `/audit` it reopens. A preference
--                      of the user — mutable, deleted when the user deletes it — and therefore NOT
--                      in the append-only trail, whose triggers it does not share. Never a line of
--                      the trail, an input of a tool or anything a conversation said: only filters.
--
-- Two unique keys: a name once per user (AUDIT_VIEW_NAME_TAKEN), and the key of a save request once
-- per user, so a double click saves one view and the second answer is the first (S-103).
--
-- Idempotent: the table and its indexes are created only if missing.
--
-- Reversal plan:
--   DROP TABLE IF EXISTS "audit_saved_views";
--
-- Never edit this file once it has been applied anywhere — create the next one instead.

CREATE TABLE IF NOT EXISTS "audit_saved_views" (
  "id" text PRIMARY KEY,
  "user_id" text NOT NULL,
  "name" text NOT NULL,
  "filters" jsonb NOT NULL,
  "request_key" text,
  "created_at" timestamptz NOT NULL,
  "updated_at" timestamptz NOT NULL,
  CONSTRAINT "audit_saved_views_name_not_blank" CHECK (length(btrim("name")) BETWEEN 1 AND 80)
);

CREATE UNIQUE INDEX IF NOT EXISTS "audit_saved_views_user_id_name_key"
  ON "audit_saved_views" ("user_id", "name");
CREATE UNIQUE INDEX IF NOT EXISTS "audit_saved_views_user_id_request_key_key"
  ON "audit_saved_views" ("user_id", "request_key") WHERE "request_key" IS NOT NULL;
