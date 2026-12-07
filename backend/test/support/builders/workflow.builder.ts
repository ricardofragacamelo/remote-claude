import type { NewRun, NewVersion, RunStepRecord } from '@application/workflow';
import { contentHashOf } from '@domain/workflow';

/** The owner of the workflows of the tests, and somebody else. */
export const WORKFLOW_OWNER = 'auth|owner';
export const WORKFLOW_STRANGER = 'auth|stranger';

/** When the tests' versions and runs are written. */
export const WORKFLOW_NOW = new Date('2026-12-07T10:00:00.000Z');

let counter = 0;

/** An id that sorts by its number, like the ULIDs the domain mints. */
export function anId(prefix = '01JWF'): string {
  counter += 1;
  return `${prefix}${String(counter).padStart(21, '0')}`;
}

/** A small valid text of a workflow, with [message] so two of them differ. */
export function workflowSource(message = 'ok', name = 'Avisar'): string {
  return `# um comentário que tem de sobreviver\nformat: remote-claude/workflow@1\nname: ${name}\ntrigger: { on: manual }\nsteps:\n  tell:\n    action: notify\n    message: "${message}"\n`;
}

/** A version about to be written, of [source]. */
export function aVersion(
  source = workflowSource(),
  overrides: Partial<NewVersion> = {},
): NewVersion {
  return {
    id: anId('01JWV'),
    source,
    contentHash: contentHashOf(source),
    format: 'remote-claude/workflow@1',
    parsed: {
      name: 'Avisar',
      trigger: { on: 'manual' },
      steps: { tell: { action: 'notify', message: 'ok' } },
    },
    valid: true,
    errors: [],
    warnings: [],
    origin: 'editor',
    importedFileName: null,
    createdAt: WORKFLOW_NOW,
    createdBy: WORKFLOW_OWNER,
    ...overrides,
  };
}

/** A run about to be created of version [versionId] of [workflowId]. */
export function aRun(
  workflowId: string | null,
  versionId: string,
  overrides: Partial<NewRun> = {},
): NewRun {
  return {
    id: anId('01JWR'),
    userId: WORKFLOW_OWNER,
    workflowId,
    versionId,
    version: 1,
    workflowName: 'Avisar',
    trigger: { on: 'manual', by: WORKFLOW_OWNER, from: 'web' },
    inputs: {},
    depth: 0,
    parentRunId: null,
    limits: { maxDepth: 3 },
    costUnit: 'usd',
    locale: 'pt-BR',
    createdAt: WORKFLOW_NOW,
    ...overrides,
  };
}

/** One entry of a timeline. */
export function aStep(seq: number, overrides: Partial<RunStepRecord> = {}): RunStepRecord {
  return {
    seq,
    step: 'tell',
    action: 'notify',
    item: null,
    visit: 1,
    attempt: 1,
    status: 'running',
    startedAt: WORKFLOW_NOW,
    finishedAt: null,
    cost: null,
    session: null,
    prompt: null,
    output: null,
    error: null,
    guidance: null,
    waitingFor: null,
    ...overrides,
  };
}
