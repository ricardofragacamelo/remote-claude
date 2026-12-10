-- The batches of a run (plan 34, B-05; proposal §8.3): one row per batch of a `foreach` or iteration
-- of a `repeat`, keyed by the entry of the loop step in the timeline — a loop visited twice has
-- batches of its own each time — and the place of the batch in it. The label keeps who wrote it
-- (`user`·`agent`, D-07): only a person's label goes in a push. The state has its own table of moves
-- in the domain; the CHECK only keeps a row from naming a state that does not exist.
--
-- `handoff`, `verification` and `commit` are what the batch left: the note of its session, the
-- result of its verification (F2) and the commit of its changes (F4).
--
-- Idempotent: the table and its index are created only when absent.
--
-- Reversal plan:
--   DROP TABLE IF EXISTS "workflow_run_items";
--
-- Never edit this file once it has been applied anywhere — create the next one instead.

CREATE TABLE IF NOT EXISTS "workflow_run_items" (
  "run_id" text NOT NULL REFERENCES "workflow_runs" ("id") ON DELETE CASCADE,
  "loop_seq" integer NOT NULL,
  "index" integer NOT NULL,
  "loop" text NOT NULL,
  "label" text,
  "label_origin" text NOT NULL,
  "value" jsonb,
  "status" text NOT NULL,
  "attempts" integer NOT NULL DEFAULT 0,
  "visits" integer NOT NULL DEFAULT 0,
  "started_at" timestamptz,
  "finished_at" timestamptz,
  "handoff" jsonb,
  "verification" jsonb,
  "commit" jsonb,
  PRIMARY KEY ("run_id", "loop_seq", "index"),
  CONSTRAINT "workflow_run_items_status_known" CHECK ("status" IN
    ('pending', 'running', 'verifying', 'fixing', 'blocked', 'done', 'skipped', 'failed')),
  CONSTRAINT "workflow_run_items_label_origin_known" CHECK ("label_origin" IN ('user', 'agent')),
  CONSTRAINT "workflow_run_items_counts" CHECK ("index" >= 0 AND "loop_seq" >= 1 AND "attempts" >= 0 AND "visits" >= 0)
);
