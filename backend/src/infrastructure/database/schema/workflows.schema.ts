import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  customType,
  index,
  integer,
  json,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

/**
 * The tables of the workflows (plan 32, B-11, migration `0041`): definitions with immutable
 * versions, activations, runs with their timeline, and what the engine keeps between transitions.
 * Each mirrors its `CREATE TABLE`; the comments of the migration say why each constraint is there.
 */

const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' });

const instant = (name: string) => timestamp(name, { withTimezone: true });

/** The id of a row and the person it is of — every table of a person's workflows starts with these. */
const owned = () => ({
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
});

export const workflows = pgTable(
  'workflows',
  {
    ...owned(),
    name: text('name').notNull(),
    activeVersion: integer('active_version'),
    /** The model of the product it carries the runs of — never listed (plan 34, migration 0053). */
    template: text('template'),
    createdAt: instant('created_at').notNull(),
    updatedAt: instant('updated_at').notNull(),
    deletedAt: instant('deleted_at'),
  },
  (table) => [
    index('workflows_user_id_idx')
      .on(table.userId, table.updatedAt.desc())
      .where(sql`${table.deletedAt} IS NULL`),
    uniqueIndex('workflows_template_key')
      .on(table.userId, table.template)
      .where(sql`${table.template} IS NOT NULL AND ${table.deletedAt} IS NULL`),
  ],
);

export const workflowVersions = pgTable(
  'workflow_versions',
  {
    id: text('id').primaryKey(),
    workflowId: text('workflow_id').references(() => workflows.id, { onDelete: 'cascade' }),
    number: integer('number').notNull(),
    source: text('source').notNull(),
    contentHash: text('content_hash').notNull(),
    format: text('format').notNull(),
    // `json`, not `jsonb`: the order of the steps is the flow (migration 0046).
    parsed: json('parsed').$type<Record<string, unknown>>(),
    valid: boolean('valid').notNull(),
    errors: jsonb('errors').$type<unknown[]>().notNull(),
    warnings: jsonb('warnings').$type<unknown[]>().notNull(),
    origin: text('origin').notNull(),
    importedFileName: text('imported_file_name'),
    createdAt: instant('created_at').notNull(),
    createdBy: text('created_by').notNull(),
  },
  (table) => [
    uniqueIndex('workflow_versions_workflow_id_number_key').on(table.workflowId, table.number),
    // A loose version (an imported run's, migration 0048): once per user and text.
    uniqueIndex('workflow_versions_loose_key')
      .on(table.createdBy, table.contentHash)
      .where(sql`${table.workflowId} IS NULL`),
    check('workflow_versions_number_positive', sql`${table.number} >= 1`),
    check(
      'workflow_versions_origin_known',
      sql`${table.origin} IN ('editor', 'import', 'template', 'restore')`,
    ),
  ],
);

export const workflowActivations = pgTable(
  'workflow_activations',
  {
    id: text('id').primaryKey(),
    workflowId: text('workflow_id')
      .notNull()
      .references(() => workflows.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    contentHash: text('content_hash').notNull(),
    activatedAt: instant('activated_at').notNull(),
    activatedBy: text('activated_by').notNull(),
    deactivatedAt: instant('deactivated_at'),
    deactivatedBy: text('deactivated_by'),
    reason: text('reason'),
    /** The language of whoever activated it (plan 37, D-28) — `null` before migration `0057`. */
    locale: text('locale'),
  },
  (table) => [
    index('workflow_activations_workflow_id_idx').on(table.workflowId, table.activatedAt.desc()),
  ],
);

export const workflowRuns = pgTable(
  'workflow_runs',
  {
    ...owned(),
    workflowId: text('workflow_id').references(() => workflows.id, { onDelete: 'set null' }),
    versionId: text('version_id')
      .notNull()
      .references(() => workflowVersions.id),
    version: integer('version').notNull(),
    workflowName: text('workflow_name').notNull(),
    origin: text('origin').notNull(),
    trigger: jsonb('trigger').$type<Record<string, unknown>>().notNull(),
    inputs: jsonb('inputs').$type<Record<string, unknown>>().notNull(),
    status: text('status').notNull(),
    position: jsonb('position').$type<Record<string, unknown>>(),
    depth: integer('depth').notNull(),
    parentRunId: text('parent_run_id'),
    limits: jsonb('limits').$type<Record<string, unknown>>().notNull(),
    costAmount: numeric('cost_amount', { precision: 20, scale: 9 }).notNull().default('0'),
    costUnit: text('cost_unit').notNull(),
    sessions: integer('sessions').notNull().default(0),
    summary: text('summary'),
    /** What a person told the next batch (plan 34, B-17, migration 0051) — cleared once it is read. */
    nextGuidance: text('next_guidance'),
    /** The folder a run of work holds until it finishes (plan 34, B-20, migration 0052). */
    workFolder: text('work_folder'),
    /** What the run did with git: where it works, on which branch (plan 34, B-20). */
    git: jsonb('git').$type<Record<string, unknown>>(),
    locale: text('locale'),
    createdAt: instant('created_at').notNull(),
    startedAt: instant('started_at'),
    finishedAt: instant('finished_at'),
    rowVersion: integer('row_version').notNull().default(1),
    // Where an imported run came from (plan 33, migration 0047) — all NULL on a native run.
    originRunId: text('origin_run_id'),
    contentHash: text('content_hash'),
    importedAt: instant('imported_at'),
    importedBy: text('imported_by'),
    importedFileName: text('imported_file_name'),
  },
  (table) => [
    index('workflow_runs_user_id_idx').on(table.userId, table.createdAt.desc(), table.id.desc()),
    index('workflow_runs_workflow_id_idx').on(table.workflowId, table.status),
    // The last finished native runs of a workflow, which the statistics by step read (plan 42, B-07).
    index('workflow_runs_stats_idx')
      .on(table.workflowId, table.finishedAt.desc())
      .where(sql`${table.origin} = 'native' AND ${table.finishedAt} IS NOT NULL`),
    index('workflow_runs_active_idx')
      .on(table.status)
      .where(sql`${table.status} IN ('queued', 'running', 'waiting', 'paused', 'interrupted')`),
    check(
      'workflow_runs_status_known',
      sql`${table.status} IN ('queued', 'running', 'waiting', 'paused', 'succeeded', 'failed', 'stopped', 'interrupted')`,
    ),
    check('workflow_runs_origin_known', sql`${table.origin} IN ('native', 'imported')`),
    uniqueIndex('workflow_runs_imported_key')
      .on(table.userId, table.originRunId, table.contentHash)
      .where(sql`${table.origin} = 'imported'`),
    check(
      'workflow_runs_imported_fields',
      sql`(${table.origin} = 'imported') = (${table.originRunId} IS NOT NULL AND ${table.contentHash} IS NOT NULL AND ${table.importedAt} IS NOT NULL AND ${table.importedBy} IS NOT NULL)`,
    ),
    check('workflow_runs_depth_range', sql`${table.depth} >= 0`),
    uniqueIndex('workflow_runs_work_folder_busy')
      .on(table.workFolder)
      .where(sql`${table.workFolder} IS NOT NULL AND ${table.finishedAt} IS NULL`),
  ],
);

export const workflowRunSteps = pgTable(
  'workflow_run_steps',
  {
    runId: text('run_id')
      .notNull()
      .references(() => workflowRuns.id, { onDelete: 'cascade' }),
    seq: integer('seq').notNull(),
    step: text('step').notNull(),
    action: text('action').notNull(),
    itemIndex: integer('item_index'),
    itemValue: text('item_value'),
    visit: integer('visit').notNull(),
    attempt: integer('attempt').notNull(),
    status: text('status').notNull(),
    startedAt: instant('started_at'),
    finishedAt: instant('finished_at'),
    costAmount: numeric('cost_amount', { precision: 20, scale: 9 }),
    sessionId: text('session_id'),
    conversation: jsonb('conversation').$type<Record<string, unknown>>(),
    sessionTitle: text('session_title'),
    /** The folder the session runs in (plan 32, B-38, migration 0045) — `NULL` when unknown. */
    sessionWorkspace: text('session_workspace'),
    prompt: text('prompt'),
    output: jsonb('output').$type<Record<string, unknown>>(),
    error: jsonb('error').$type<Record<string, unknown>>(),
    guidance: text('guidance'),
    waitingFor: text('waiting_for'),
    /** The agent the step's session opened with (plan 42, D-16, migration `0060`) — `NULL` before it. */
    agent: jsonb('agent').$type<Record<string, unknown>>(),
  },
  (table) => [
    primaryKey({ columns: [table.runId, table.seq] }),
    index('workflow_run_steps_session_id_idx')
      .on(table.sessionId)
      .where(sql`${table.sessionId} IS NOT NULL`),
    check(
      'workflow_run_steps_status_known',
      sql`${table.status} IN ('pending', 'running', 'waiting', 'succeeded', 'failed', 'skipped', 'cancelled')`,
    ),
    check('workflow_run_steps_seq_positive', sql`${table.seq} >= 1`),
  ],
);

/** The batches of a run (plan 34, B-05, migration `0049`): one row per batch, by loop entry and place. */
export const workflowRunItems = pgTable(
  'workflow_run_items',
  {
    runId: text('run_id')
      .notNull()
      .references(() => workflowRuns.id, { onDelete: 'cascade' }),
    loopSeq: integer('loop_seq').notNull(),
    index: integer('index').notNull(),
    loop: text('loop').notNull(),
    label: text('label'),
    labelOrigin: text('label_origin').notNull(),
    value: jsonb('value').$type<unknown>(),
    status: text('status').notNull(),
    attempts: integer('attempts').notNull().default(0),
    visits: integer('visits').notNull().default(0),
    startedAt: instant('started_at'),
    finishedAt: instant('finished_at'),
    handoff: jsonb('handoff').$type<Record<string, unknown>>(),
    verification: jsonb('verification').$type<Record<string, unknown>>(),
    commit: jsonb('commit').$type<Record<string, unknown>>(),
  },
  (table) => [
    primaryKey({ columns: [table.runId, table.loopSeq, table.index] }),
    check(
      'workflow_run_items_status_known',
      sql`${table.status} IN ('pending', 'running', 'verifying', 'fixing', 'blocked', 'done', 'skipped', 'failed')`,
    ),
    check('workflow_run_items_label_origin_known', sql`${table.labelOrigin} IN ('user', 'agent')`),
    check(
      'workflow_run_items_counts',
      sql`${table.index} >= 0 AND ${table.loopSeq} >= 1 AND ${table.attempts} >= 0 AND ${table.visits} >= 0`,
    ),
  ],
);

export const workflowRemediations = pgTable(
  'workflow_remediations',
  {
    id: text('id').primaryKey(),
    runId: text('run_id')
      .notNull()
      .references(() => workflowRuns.id, { onDelete: 'cascade' }),
    errorSeq: integer('error_seq'),
    action: text('action').notNull(),
    text: text('text'),
    by: text('by').notNull(),
    from: text('from'),
    at: instant('at').notNull(),
    outcome: text('outcome'),
    /** `imported` for one that came in a package (plan 33, D-14). */
    origin: text('origin').notNull().default('native'),
  },
  (table) => [
    index('workflow_remediations_run_id_idx').on(table.runId, table.at),
    check(
      'workflow_remediations_outcome_known',
      sql`${table.outcome} IS NULL OR ${table.outcome} IN ('applied', 'succeeded', 'failed')`,
    ),
    check('workflow_remediations_origin_known', sql`${table.origin} IN ('native', 'imported')`),
  ],
);

export const workflowRunDecisions = pgTable(
  'workflow_run_decisions',
  {
    decisionId: text('decision_id').primaryKey(),
    runId: text('run_id')
      .notNull()
      .references(() => workflowRuns.id, { onDelete: 'cascade' }),
    stepSeq: integer('step_seq').notNull(),
    step: text('step').notNull(),
    itemIndex: integer('item_index'),
  },
  (table) => [index('workflow_run_decisions_run_id_idx').on(table.runId)],
);

export const workflowTriggerKeys = pgTable(
  'workflow_trigger_keys',
  {
    workflowId: text('workflow_id').notNull(),
    eventId: text('event_id').notNull(),
    runId: text('run_id')
      .notNull()
      .references(() => workflowRuns.id, { onDelete: 'cascade' }),
    createdAt: instant('created_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.workflowId, table.eventId] })],
);

export const workflowWaits = pgTable(
  'workflow_waits',
  {
    runId: text('run_id')
      .primaryKey()
      .references(() => workflowRuns.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    reference: text('reference'),
    until: instant('until'),
  },
  (table) => [
    index('workflow_waits_until_idx')
      .on(table.until)
      .where(sql`${table.until} IS NOT NULL`),
    index('workflow_waits_reference_idx')
      .on(table.kind, table.reference)
      .where(sql`${table.reference} IS NOT NULL`),
    check(
      'workflow_waits_kind_known',
      sql`${table.kind} IN ('turn', 'close', 'decision', 'time', 'capacity', 'run', 'condition', 'command')`,
    ),
  ],
);

export const workflowRunLogs = pgTable(
  'workflow_run_logs',
  {
    runId: text('run_id')
      .notNull()
      .references(() => workflowRuns.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    content: bytea('content').notNull(),
    originalSize: integer('original_size').notNull(),
    truncated: boolean('truncated').notNull(),
  },
  (table) => [primaryKey({ columns: [table.runId, table.name] })],
);

export const workflowSettings = pgTable('workflow_settings', {
  userId: text('user_id').primaryKey(),
  paused: boolean('paused').notNull(),
  updatedAt: instant('updated_at').notNull(),
});

export const workflowHeldTriggers = pgTable(
  'workflow_held_triggers',
  {
    ...owned(),
    workflowId: text('workflow_id')
      .notNull()
      .references(() => workflows.id, { onDelete: 'cascade' }),
    eventId: text('event_id').notNull(),
    fact: jsonb('fact').$type<Record<string, unknown>>().notNull(),
    manual: jsonb('manual').$type<Record<string, unknown>>(),
    receivedAt: instant('received_at').notNull(),
    expiresAt: instant('expires_at').notNull(),
  },
  (table) => [
    uniqueIndex('workflow_held_triggers_workflow_id_event_id_key').on(
      table.workflowId,
      table.eventId,
    ),
    index('workflow_held_triggers_user_id_idx').on(table.userId, table.receivedAt),
  ],
);

/**
 * One delivery of an `email.send` or a `webhook.call` (plan 37, B-06, migration `0057`), unique by the
 * run, the batch, the step, the visit and the channel — written `sending` before the call, with the
 * `Message-ID` or `Idempotency-Key` it carries; one resend of an uncertain one, at most (D-16).
 */
export const workflowDeliveries = pgTable(
  'workflow_deliveries',
  {
    id: text('id').primaryKey(),
    channel: text('channel').notNull(),
    runId: text('run_id')
      .notNull()
      .references(() => workflowRuns.id, { onDelete: 'cascade' }),
    item: integer('item'),
    step: text('step').notNull(),
    visit: integer('visit').notNull(),
    reference: text('reference').notNull(),
    status: text('status').notNull(),
    outcome: text('outcome'),
    attempts: integer('attempts').notNull().default(0),
    resendCount: integer('resend_count').notNull().default(0),
    claimedBy: text('claimed_by').notNull(),
    createdAt: instant('created_at').notNull(),
    updatedAt: instant('updated_at').notNull(),
    // What a webhook answered (migration 0058, D-39): said again by a step acted on after a restart.
    answer: jsonb('answer').$type<Record<string, unknown>>(),
  },
  (table) => [
    unique('workflow_deliveries_key')
      .on(table.runId, table.item, table.step, table.visit, table.channel)
      .nullsNotDistinct(),
    check('workflow_deliveries_channel_known', sql`${table.channel} IN ('mail', 'webhook')`),
    check(
      'workflow_deliveries_status_known',
      sql`${table.status} IN ('sending', 'sent', 'failed')`,
    ),
    check('workflow_deliveries_resend_once', sql`${table.resendCount} BETWEEN 0 AND 1`),
    check('workflow_deliveries_visit_positive', sql`${table.visit} >= 1`),
  ],
);

/**
 * When the active version of a workflow with a `schedule` trigger fires (plan 37, B-12, migration
 * `0059`): written by the activation, moved on by the job with a conditional update on the
 * `next_fire_at` and the `version` it read; the newest 20 times that did not fire in `missed`.
 */
export const workflowSchedules = pgTable(
  'workflow_schedules',
  {
    workflowId: text('workflow_id')
      .primaryKey()
      .references(() => workflows.id, { onDelete: 'cascade' }),
    userId: text('user_id').notNull(),
    version: integer('version').notNull(),
    cron: text('cron').notNull(),
    timezone: text('timezone').notNull(),
    nextFireAt: instant('next_fire_at').notNull(),
    lastFiredAt: instant('last_fired_at'),
    lastEvaluatedAt: instant('last_evaluated_at').notNull(),
    missed: jsonb('missed').$type<unknown[]>().notNull().default([]),
  },
  (table) => [
    index('workflow_schedules_next_fire_at_idx').on(table.nextFireAt),
    index('workflow_schedules_user_id_idx').on(table.userId),
    check('workflow_schedules_version_positive', sql`${table.version} >= 1`),
    check('workflow_schedules_cron_length', sql`char_length(${table.cron}) BETWEEN 9 AND 200`),
    check(
      'workflow_schedules_timezone_length',
      sql`char_length(${table.timezone}) BETWEEN 1 AND 64`,
    ),
    check(
      'workflow_schedules_missed_bounded',
      sql`jsonb_typeof(${table.missed}) = 'array' AND jsonb_array_length(${table.missed}) <= 20`,
    ),
  ],
);

/**
 * The test cases of a workflow (plan 42, B-05, migration `0060`): of the workflow, never of a version;
 * the name unique in it, at most 50 — the use case counts them in the transaction that inserts.
 */
export const workflowTestCases = pgTable(
  'workflow_test_cases',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    userId: text('user_id').notNull(),
    workflowId: text('workflow_id')
      .notNull()
      .references(() => workflows.id, { onDelete: 'cascade' }),
    inputs: jsonb('inputs').$type<Record<string, unknown>>().notNull().default({}),
    choices: jsonb('choices').$type<unknown[]>().notNull().default([]),
    failures: jsonb('failures').$type<string[]>().notNull().default([]),
    fromStep: text('from_step'),
    expectedPath: jsonb('expected_path').$type<string[]>(),
    createdAt: instant('created_at').notNull(),
    updatedAt: instant('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('workflow_test_cases_workflow_name_key').on(table.workflowId, table.name),
    check('workflow_test_cases_name_length', sql`char_length(${table.name}) BETWEEN 1 AND 80`),
    check('workflow_test_cases_inputs_object', sql`jsonb_typeof(${table.inputs}) = 'object'`),
    check('workflow_test_cases_choices_array', sql`jsonb_typeof(${table.choices}) = 'array'`),
    check('workflow_test_cases_failures_array', sql`jsonb_typeof(${table.failures}) = 'array'`),
    check(
      'workflow_test_cases_expected_path_array',
      sql`${table.expectedPath} IS NULL OR jsonb_typeof(${table.expectedPath}) = 'array'`,
    ),
  ],
);
