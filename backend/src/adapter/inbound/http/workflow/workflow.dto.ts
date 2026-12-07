import { z } from 'zod';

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
  })
  .strict();

export type RemediationDto = z.infer<typeof remediationSchema>;
