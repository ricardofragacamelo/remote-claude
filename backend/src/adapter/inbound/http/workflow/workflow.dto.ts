import { z } from 'zod';

import { RUN_STATUSES } from '@domain/workflow';

/** The longest text of a workflow a route takes (plan 32, D-30): 256 KiB. */
export const WORKFLOW_TEXT_MAX = 262_144;

/** A workflow's id, as a route names it: a ULID. */
export const workflowIdSchema = z.string().regex(/^[0-9A-Za-z]{1,64}$/);

/** A version's number, as a route names it. */
export const versionNumberSchema = z.coerce.number().int().min(1).max(1_000_000);

/** What creating, saving and validating a workflow are sent: its text. */
export const workflowTextSchema = z.object({ yaml: z.string().max(WORKFLOW_TEXT_MAX) }).strict();

export type WorkflowTextDto = z.infer<typeof workflowTextSchema>;

/** What activating a version is sent: which one, and the hash of the text that was reviewed. */
export const activationSchema = z
  .object({ version: z.number().int().min(1), contentHash: z.string().min(1).max(128) })
  .strict();

export type ActivationDto = z.infer<typeof activationSchema>;

/** The global switch. */
export const pauseSchema = z.object({ paused: z.boolean() }).strict();

export type PauseDto = z.infer<typeof pauseSchema>;

/**
 * The version an `If-Match` names: a number, bare or quoted as an entity tag. `null` when the header
 * is absent; `undefined` when it is there and is not one.
 */
export function versionOfIfMatch(header: string | undefined): number | null | undefined {
  if (header === undefined) {
    return null;
  }
  const match = /^(?:W\/)?"?(\d{1,7})"?$/.exec(header.trim());
  return match === null ? undefined : Number(match[1]);
}

/** What a manual run is sent: the inputs of the form (S-77). */
export const manualRunSchema = z
  .object({ inputs: z.record(z.string(), z.unknown()).default({}) })
  .strict();

export type ManualRunDto = z.infer<typeof manualRunSchema>;

/**
 * An answer of an earlier request of a dry-run: a branch (plan 36, D-12) — the remediation of a
 * delivery is one —, or a value typed for a reference no `example` fills (plan 42, D-02). One of the
 * two, never both.
 */
export const dryRunChoiceSchema = z
  .object({
    key: z.string().min(1).max(200),
    branch: z.number().int().min(0).max(50).optional(),
    value: z.string().max(4_000).optional(),
  })
  .strict()
  .refine((choice) => (choice.branch === undefined) !== (choice.value === undefined), {
    message: 'a branch or a value',
  });

/**
 * What a dry-run is asked with (plan 36, B-20; D-13): the text on the editor — saved or not — or a
 * version, the inputs, the branches chosen before, and "always the first".
 */
export const dryRunSchema = z
  .object({
    yaml: z.string().max(WORKFLOW_TEXT_MAX).nullable().default(null),
    version: z.number().int().min(1).max(1_000_000).nullable().default(null),
    inputs: z.record(z.string(), z.unknown()).default({}),
    choices: z.array(dryRunChoiceSchema).max(500).default([]),
    firstBranch: z.boolean().default(false),
    // Plan 42, D-01: the step it begins at, and the steps that fail in the simulation.
    from: z.string().min(1).max(80).nullable().default(null),
    failures: z.array(z.string().min(1).max(80)).max(20).default([]),
  })
  .strict();

export type DryRunDto = z.infer<typeof dryRunSchema>;

/** The id of a run in a route. */
export const runIdSchema = workflowIdSchema;

/**
 * A remediation of an error of a run (B-23): the entry the error is on, the verb, a text when the
 * verb takes one, and the new ceiling of a `raiseLimitAndContinue` — a number, or a duration.
 */
export const remediationSchema = z
  .object({
    error: z.number().int().min(1).max(1_000_000),
    action: z.string().min(1).max(64),
    text: z.string().max(4_000).optional(),
    value: z.union([z.number().positive(), z.string().min(1).max(32)]).optional(),
    // The remediations of the chained work (plan 34, B-16).
    step: z.string().min(1).max(64).optional(),
    item: z.number().int().min(0).max(1_000).optional(),
    rule: z
      .object({ pattern: z.string().min(1).max(4_096), scope: z.enum(['project', 'always']) })
      .strict()
      .optional(),
    version: z.number().int().min(1).optional(),
  })
  .strict();

export type RemediationDto = z.infer<typeof remediationSchema>;

/** The place of a batch in its loop, by its path (plan 34, B-17). */
export const itemIndexSchema = z.coerce.number().int().min(0).max(1_000);

/** A control of a batch, by its path (plan 34, B-17). */
export const itemControlSchema = z.enum(['skip', 'retry', 'takeover', 'handback']);

/** What a control of a batch may say besides itself: `retry` with its commit taken back (S-116). */
export const itemControlBodySchema = z
  .object({ revertCommit: z.boolean().optional() })
  .strict()
  .optional()
  .transform((body) => body ?? {});

export type ItemControlBodyDto = z.infer<typeof itemControlBodySchema>;

/** The name of a log of a run, by its path (plan 34, B-32): as the run names them. */
export const runLogNameSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9._-]+$/);

/** `GET /workflow-runs/:id/diff`: one batch, or — without it — the whole branch of the run. */
export const runDiffQuerySchema = z
  .object({ item: z.coerce.number().int().min(0).max(1_000).optional() })
  .strict();

export type RunDiffQueryDto = z.infer<typeof runDiffQuerySchema>;

/** A control of a run, by its path (plan 32, B-29). */
export const runControlSchema = z.enum(['pause', 'resume', 'stop', 'abort', 'continue']);

/** `POST /workflow-runs/:id/guidance`: the text, for the session in course (`nextItem` is plan 34's). */
export const guidanceSchema = z
  .object({
    text: z.string().trim().min(1).max(4_000),
    // The session in course, or the next batch (plan 34, B-17).
    target: z.enum(['current', 'nextItem']),
  })
  .strict();

export type GuidanceDto = z.infer<typeof guidanceSchema>;

/** `PATCH /workflow-runs/:id/limits`: at least one, each within the installation's ceiling. */
export const runLimitsSchema = z
  .object({
    maxCostUsd: z.number().positive().optional(),
    timeout: z.union([z.number().int().positive(), z.string().min(1).max(32)]).optional(),
    maxSessions: z.number().int().positive().optional(),
  })
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: 'at least one limit' });

export type RunLimitsDto = z.infer<typeof runLimitsSchema>;

/** `GET /workflow-runs`: the caller's runs, newest first — of one workflow, in one state. */
export const runListSchema = z
  .object({
    workflowId: z.string().min(1).max(128).optional(),
    status: z.enum(RUN_STATUSES).optional(),
    origin: z.enum(['native', 'imported']).optional(),
    cursor: z.string().min(1).max(256).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();

export type RunListDto = z.infer<typeof runListSchema>;

/** `POST /workflows/export`: the workflows to put in one `.zip`. */
export const exportManySchema = z
  .object({ ids: z.array(workflowIdSchema).min(1).max(100) })
  .strict();

export type ExportManyDto = z.infer<typeof exportManySchema>;

/** `POST /workflows/:id/export-to`: where in an allowed folder, and the version of what it replaces. */
export const exportToSchema = z
  .object({
    workspace: z.string().min(1).max(4_096),
    path: z.string().min(1).max(4_096),
    ifMatch: z.string().min(1).max(200).optional(),
    version: z.number().int().min(1).max(1_000_000).optional(),
  })
  .strict();

export type ExportToDto = z.infer<typeof exportToSchema>;

/** `?version=` of an export, and `?preview=` of an import. */
export const exportQuerySchema = z
  .object({ version: z.coerce.number().int().min(1).max(1_000_000).optional() })
  .strict();

export const importQuerySchema = z
  .object({ preview: z.enum(['true', 'false']).default('false') })
  .strict();

/** Where each file goes — a workflow of the user, or `new` (D-28). */
const targetsSchema = z.record(
  z.string().min(1).max(255),
  z.union([workflowIdSchema, z.literal('new')]),
);

/** `POST /workflows/import` in JSON: a pasted text, or a file of an allowed folder. */
export const importBodySchema = z.union([
  z
    .object({
      yaml: z.string().min(1).max(16_777_216),
      fileName: z.string().min(1).max(255).optional(),
      targets: targetsSchema.optional(),
    })
    .strict(),
  z
    .object({
      workspace: z.string().min(1).max(4_096),
      path: z.string().min(1).max(4_096),
      targets: targetsSchema.optional(),
    })
    .strict(),
]);

export type ImportBodyDto = z.infer<typeof importBodySchema>;

/** The `targets` field of a multipart import, as the JSON it carries. */
export const importTargetsSchema = targetsSchema;

/** The id of a model of the product in a route (plan 34, B-28). */
export const templateIdSchema = z.string().min(1).max(64);

/** The fields of a model's form besides its inputs (plan 34, B-28; D-29). */
const templateFields = {
  workspace: z.string().min(1).max(4_096),
  autonomy: z.enum(['supervised', 'balanced', 'autonomous']).default('balanced'),
  // The agent of the run — each absent for its configured default (ADR-034).
  engine: z.string().min(1).max(64).optional(),
  model: z.string().min(1).max(200).optional(),
  effort: z.string().min(1).max(64).optional(),
  // Refused by the use case when it is no amount, naming the field as every other rule of the form.
  budgetUsd: z.number().optional(),
  timeout: z.string().min(1).max(16).optional(),
  commit: z.enum(['perItem', 'atEnd', 'never']).optional(),
};

/** `POST /workflow-templates/:id/runs`: the inputs of the model and the fields of its form. */
export const templateRunSchema = z
  .object({ inputs: z.record(z.string(), z.unknown()).default({}), ...templateFields })
  .strict();

export type TemplateRunDto = z.infer<typeof templateRunSchema>;

/**
 * `POST /workflow-templates/:id/customize`: the fields of the form, and the words the person reads
 * for each key of the model, in their language (D-76).
 */
export const templateCustomizeSchema = z
  .object({ ...templateFields, texts: z.record(z.string().max(200), z.string().max(2_000)) })
  .strict();

export type TemplateCustomizeDto = z.infer<typeof templateCustomizeSchema>;

/** The idempotency key of a request to run a model (S-173). */
export const idempotencyKeySchema = z.string().min(1).max(128).optional();

/** `POST /workflows/scope` (plan 42, B-04): the text on the editor and the step — `null` for none. */
export const scopeSchema = z
  .object({
    yaml: z.string().max(WORKFLOW_TEXT_MAX),
    step: z.string().min(1).max(80).nullable(),
  })
  .strict();

export type ScopeDto = z.infer<typeof scopeSchema>;

/** The id of a test case in a route (plan 42, B-05). */
export const testCaseIdSchema = workflowIdSchema;

/**
 * A test case, whole (plan 42, D-04): a name of 1 to 80 characters, the inputs, the answers, at most
 * 20 failures, the step it begins at and, optionally, the way it should go.
 */
export const testCaseSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    inputs: z.record(z.string(), z.unknown()).default({}),
    choices: z.array(dryRunChoiceSchema).max(500).default([]),
    failures: z.array(z.string().min(1).max(80)).max(20).default([]),
    from: z.string().min(1).max(80).nullable().default(null),
    expectedPath: z.array(z.string().min(1).max(80)).max(2_000).nullable().default(null),
  })
  .strict();

export type TestCaseDto = z.infer<typeof testCaseSchema>;

/** The triggers a run may have been fired by — the `on` of the format (plan 42, D-17). */
export const RUN_TRIGGERS = [
  'manual',
  'session.started',
  'session.turnCompleted',
  'session.closed',
  'session.questionAsked',
  'session.planProposed',
  'permission.requested',
  'tool.completed',
  'files.changed',
  'workflow.runFinished',
  'schedule',
] as const;

/**
 * `GET /workflows/:id/step-stats` (plan 42, B-07, D-06, D-17): the last 1 to 50 finished runs
 * (20 by default), of every version or the active one, of any trigger or of one.
 */
export const stepStatsQuerySchema = z
  .object({
    runs: z.coerce.number().int().min(1).max(50).default(20),
    version: z.enum(['all', 'active']).default('all'),
    trigger: z.enum(['all', ...RUN_TRIGGERS]).default('all'),
  })
  .strict();

export type StepStatsQueryDto = z.infer<typeof stepStatsQuerySchema>;
