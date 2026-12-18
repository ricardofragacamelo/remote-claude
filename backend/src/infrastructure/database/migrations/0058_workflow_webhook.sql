-- The webhook of workflows (plan 37, F2 — B-10):
--
-- `workflow_deliveries.answer`
--
-- What the destination of a `webhook.call` answered — `{ status, ok, body, location }` — kept with
-- the delivery once it is `sent` (D-39). A step acted on again after a restart finds its delivery
-- `sent` by the key and must not call again (S-64); without the answer kept here, the body the
-- following steps read would be lost. NULL for a mail, and for every delivery before this migration.
-- The body is bounded by RC_WEBHOOK_MAX_RESPONSE_BYTES (1 MiB by default): an answer above it is never
-- `sent` (D-12).
--
-- Idempotent: the column is added only if missing.
--
-- Reversal plan:
--   ALTER TABLE "workflow_deliveries" DROP COLUMN IF EXISTS "answer";
--
-- Never edit this file once it has been applied anywhere — create the next one instead.

ALTER TABLE "workflow_deliveries" ADD COLUMN IF NOT EXISTS "answer" jsonb;
