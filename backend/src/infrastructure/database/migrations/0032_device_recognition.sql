-- The device recognises itself (plan 17, B-06): the owner's label, what the phone reports about
-- itself, and the last push it was sent.
--
-- `devices`
--
-- Six columns, every one nullable — the rows of today have none of this, and no device changes state
-- by migrating (S-13):
--
--   label                    the owner's label (D-03), 1 to 60 characters; NULL shows the name the
--                            app reports, which `name` goes on holding. No registration writes it.
--   model, os_version        what the app reports (≤ 100 and ≤ 50 characters, as the contract)
--   notification_permission  granted · denied · notAsked · unavailable; NULL is "the app did not
--                            say", never denied (D-05)
--   last_push_at,            the instant and the outcome of the last push — delivered · tokenRejected
--   last_push_outcome        · rejected · failed —, both or neither; never anything it carried
--
-- The verification code (D-04) is not a column: it is recomputed from `install_id`, so it can never
-- disagree with the device. Neither is "connected now", which comes from the registry in memory.
--
-- Idempotent: every column and constraint is added only if missing — run twice, it changes nothing
-- the second time. No existing row is touched.
--
-- Reversal plan:
--   ALTER TABLE "devices"
--     DROP CONSTRAINT IF EXISTS "devices_last_push_whole",
--     DROP CONSTRAINT IF EXISTS "devices_last_push_outcome_known",
--     DROP CONSTRAINT IF EXISTS "devices_notification_permission_known",
--     DROP CONSTRAINT IF EXISTS "devices_os_version_bounded",
--     DROP CONSTRAINT IF EXISTS "devices_model_bounded",
--     DROP CONSTRAINT IF EXISTS "devices_label_bounded",
--     DROP COLUMN IF EXISTS "last_push_outcome",
--     DROP COLUMN IF EXISTS "last_push_at",
--     DROP COLUMN IF EXISTS "notification_permission",
--     DROP COLUMN IF EXISTS "os_version",
--     DROP COLUMN IF EXISTS "model",
--     DROP COLUMN IF EXISTS "label";
--
-- Never edit this file once it has been applied anywhere — create the next one instead.

ALTER TABLE "devices"
  ADD COLUMN IF NOT EXISTS "label" text,
  ADD COLUMN IF NOT EXISTS "model" text,
  ADD COLUMN IF NOT EXISTS "os_version" text,
  ADD COLUMN IF NOT EXISTS "notification_permission" text,
  ADD COLUMN IF NOT EXISTS "last_push_at" timestamptz,
  ADD COLUMN IF NOT EXISTS "last_push_outcome" text;

ALTER TABLE "devices" DROP CONSTRAINT IF EXISTS "devices_label_bounded";
ALTER TABLE "devices" ADD CONSTRAINT "devices_label_bounded"
  CHECK ("label" IS NULL OR char_length("label") BETWEEN 1 AND 60);

ALTER TABLE "devices" DROP CONSTRAINT IF EXISTS "devices_model_bounded";
ALTER TABLE "devices" ADD CONSTRAINT "devices_model_bounded"
  CHECK ("model" IS NULL OR char_length("model") <= 100);

ALTER TABLE "devices" DROP CONSTRAINT IF EXISTS "devices_os_version_bounded";
ALTER TABLE "devices" ADD CONSTRAINT "devices_os_version_bounded"
  CHECK ("os_version" IS NULL OR char_length("os_version") <= 50);

ALTER TABLE "devices" DROP CONSTRAINT IF EXISTS "devices_notification_permission_known";
ALTER TABLE "devices" ADD CONSTRAINT "devices_notification_permission_known"
  CHECK (
    "notification_permission" IS NULL
    OR "notification_permission" IN ('granted', 'denied', 'notAsked', 'unavailable')
  );

ALTER TABLE "devices" DROP CONSTRAINT IF EXISTS "devices_last_push_outcome_known";
ALTER TABLE "devices" ADD CONSTRAINT "devices_last_push_outcome_known"
  CHECK (
    "last_push_outcome" IS NULL
    OR "last_push_outcome" IN ('delivered', 'tokenRejected', 'rejected', 'failed')
  );

ALTER TABLE "devices" DROP CONSTRAINT IF EXISTS "devices_last_push_whole";
ALTER TABLE "devices" ADD CONSTRAINT "devices_last_push_whole"
  CHECK (("last_push_at" IS NULL) = ("last_push_outcome" IS NULL));
