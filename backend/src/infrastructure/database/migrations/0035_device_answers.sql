-- Which device answered a permission request (plan 17, B-13, D-08).
--
-- `audit_entries`
--
--   resolved_by_device_id   the device a decision came from — the approved phone whose socket
--                           answered. NULL when the answer came from the browser, when nobody
--                           answered (a rule, the deadline), and on every `recorded` entry, which
--                           fires before anybody has voted. It is part of the verdict, beside
--                           `resolved_by` and `resolved_from`, and the CHECK that keeps a verdict
--                           off a `recorded` entry now names it too.
--
-- No foreign key to `devices`, on purpose: a pending registration past its deadline is deleted by
-- the sweep, and the trail keeps saying which installation answered after the row is gone — the
-- trail outlives what it is about (plan 14 shows it).
--
-- An entry written before this column is attributed to no device, never guessed at (R-08): the
-- column is added NULL and nothing fills it in. `ADD COLUMN` without a default does not rewrite a
-- row, so the append-only trigger — which refuses every `UPDATE` — has nothing to refuse (S-67).
--
-- The index serves the device's history: its answers, newest first, by keyset over `seq`; only the
-- rows that name a device need it.
--
-- Idempotent: every column, constraint and index is added only if missing, or replaced by the same
-- text — run twice, it changes nothing the second time.
--
-- Reversal plan:
--   DROP INDEX IF EXISTS "audit_entries_resolved_by_device_id_seq_idx";
--   ALTER TABLE "audit_entries" DROP CONSTRAINT "audit_entries_recorded_has_no_verdict";
--   ALTER TABLE "audit_entries" ADD CONSTRAINT "audit_entries_recorded_has_no_verdict" CHECK (
--     … the text of 0009 … );
--   ALTER TABLE "audit_entries" DROP COLUMN "resolved_by_device_id";
--
-- Never edit this file once it has been applied anywhere — create the next one instead.

ALTER TABLE "audit_entries" ADD COLUMN IF NOT EXISTS "resolved_by_device_id" text;

ALTER TABLE "audit_entries" DROP CONSTRAINT IF EXISTS "audit_entries_recorded_has_no_verdict";
ALTER TABLE "audit_entries" ADD CONSTRAINT "audit_entries_recorded_has_no_verdict"
  CHECK (
    "decision" <> 'recorded'
    OR (
      "request_id" IS NULL AND "auto" IS NULL AND "rule_id" IS NULL
      AND "scope" IS NULL AND "resolved_by" IS NULL AND "resolved_from" IS NULL
      AND "resolved_by_device_id" IS NULL
    )
  );

CREATE INDEX IF NOT EXISTS "audit_entries_resolved_by_device_id_seq_idx"
  ON "audit_entries" ("resolved_by_device_id", "seq" DESC)
  WHERE "resolved_by_device_id" IS NOT NULL;
