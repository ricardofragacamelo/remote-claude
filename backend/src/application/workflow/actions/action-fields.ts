import {
  fenceExternal,
  fieldNames,
  interpolate,
  interpolateWith,
  readsWebhookBody,
  webhookStepsOf,
} from '@domain/workflow';
import type { WorkflowStep } from '@domain/workflow';
import type { ActionContext, ActionOutcome, StepSession } from '../ports/workflow-action.port';
import type { WorkflowTrailEntry } from '../ports/run-engine.port';
import type { StoredRun } from '../ports/workflow-run.repository';
import { runLimit } from '../run-limits';

/** The field [name] of the step, as written — a string, or `null` when it is not one. */
export function rawText(step: WorkflowStep, name: string): string | null {
  const value = step.fields[name];
  return typeof value === 'string' ? value : null;
}

/**
 * The field [name] of the step with its templates filled from the run (§6.6) — `null` when the step
 * does not write it.
 *
 * @throws {import('@domain/workflow').TemplateValueMissingError} a path the run does not have: the
 *   step fails, never with an empty string
 */
export function textField(context: ActionContext, name: string): string | null {
  const raw = rawText(context.step, name);
  return raw === null ? null : interpolate(raw, context.scope);
}

/**
 * A field the format requires of the step — [textField], or the step is not one this engine wrote.
 *
 * @throws {Error} the field is absent: the step fails, with the cause in its error
 */
export function requiredText(context: ActionContext, name: string): string {
  const value = textField(context, name);
  if (value === null) {
    throw new MissingFieldError(context.step.name, name);
  }
  return value;
}

/**
 * The `prompt` of a step that drives a session, filled from the run — the answer of a webhook fenced
 * and labelled as data a third party wrote, never instructions (plan 37, D-12, S-124).
 *
 * @throws {Error} as {@link requiredText}
 */
export function promptText(context: ActionContext): string {
  const template = requiredRaw(context.step, 'prompt');
  const webhooks = webhookStepsOf(context.definition);
  return interpolateWith(template, context.scope, (expression, text) => {
    const names = fieldNames(expression.path);
    return readsWebhookBody(names, webhooks) ? fenceExternal(String(names[1]), text) : text;
  });
}

/** A field the format requires of the step, as written. @throws {Error} as {@link requiredText} */
export function requiredRaw(step: WorkflowStep, name: string): string {
  const value = rawText(step, name);
  if (value === null) {
    throw new MissingFieldError(step.name, name);
  }
  return value;
}

/** A step without a field the format requires of it — a definition this engine never validated. */
export class MissingFieldError extends Error {
  constructor(step: string, field: string) {
    super(`step ${step} has no ${field}`);
    this.name = 'MissingFieldError';
  }
}

/** The field [name] of the step as a record, or `null`. */
export function recordField(
  step: WorkflowStep,
  name: string,
): Readonly<Record<string, unknown>> | null {
  const value = step.fields[name];
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Readonly<Record<string, unknown>>)
    : null;
}

/** The session the step's own entry keeps — the one it opened or drove. */
export function entrySession(context: ActionContext): StepSession | null {
  return context.run.steps.find((entry) => entry.seq === context.seq)?.session ?? null;
}

/** The session that triggered the run, when a fact of a session did. */
function triggerSession(run: StoredRun): StepSession | null {
  const data = run.trigger['data'];
  const session =
    typeof data === 'object' && data !== null
      ? (data as Readonly<Record<string, unknown>>)['session']
      : undefined;
  if (typeof session !== 'object' || session === null) {
    return null;
  }
  const subject = session as Readonly<Record<string, unknown>>;
  const conversation = subject['conversation'];
  return typeof subject['id'] === 'string'
    ? {
        id: subject['id'],
        conversation:
          typeof conversation === 'object' && conversation !== null
            ? (conversation as { engine: string; id: string })
            : null,
        title: null,
        workspace: typeof subject['workspace'] === 'string' ? subject['workspace'] : null,
      }
    : null;
}

/**
 * The session [sessionId] when it is the run's — one a step of it opened, or the one whose fact
 * started it (S-131) — or `null`: a run never drives a session that is not its own.
 */
export function runSession(run: StoredRun, sessionId: string): StepSession | null {
  const opened = run.steps.find((entry) => entry.session?.id === sessionId)?.session ?? null;
  if (opened !== null) {
    return opened;
  }
  const trigger = triggerSession(run);
  return trigger?.id === sessionId ? trigger : null;
}

/** Who opens a decision from a step: the run, its workflow and the entry — the same entry, the same decision. */
export function deciderOf(context: ActionContext): {
  readonly userId: string;
  readonly runId: string;
  readonly workflowName: string;
  readonly step: string;
  readonly seq: number;
  readonly attempt: number;
} {
  const { run, step } = context;
  return {
    userId: run.userId,
    runId: run.id,
    workflowName: run.workflowName,
    step: step.name,
    seq: context.seq,
    attempt: context.attempt,
  };
}

/** The step waits for the decision [decisionId] it opened, linked to the run (D-27). */
export function awaitingDecision(
  context: ActionContext,
  decisionId: string,
  prompt?: string,
): ActionOutcome {
  return {
    kind: 'waiting',
    wait: { kind: 'decision', reference: decisionId },
    decision: { decisionId, stepSeq: context.seq, step: context.step.name, itemIndex: null },
    ...(prompt === undefined ? {} : { prompt }),
  };
}

/**
 * The folder a step works in: the one it names — inside the run's worktree, when the run has one,
 * so the person's folder stays untouched (plan 34, S-118).
 */
export function workFolderIn(run: Pick<StoredRun, 'git'>, folder: string): string {
  const git = run.git ?? null;
  if (git === null || !git.worktree) {
    return folder;
  }
  if (folder === git.origin) {
    return git.folder;
  }
  return folder.startsWith(`${git.origin}/`)
    ? `${git.folder}${folder.slice(git.origin.length)}`
    : folder;
}

/**
 * When a run that started ends at the latest — what a rule granted for the run lasts (S-51). `null`
 * for a run with no limit of time: the rule then lives as long as the installation lets one, and the
 * end of the run takes it back all the same (D-90, D-84).
 */
export function runEndOf(run: Pick<StoredRun, 'startedAt' | 'limits'>): Date | null {
  const timeoutMs = runLimit(run, 'timeoutMs');
  if (timeoutMs === null) {
    return null;
  }
  // A run whose step acts has started.
  const started = (run.startedAt as Date).getTime();
  return new Date(started + timeoutMs);
}

/** A step that looks again by itself at [at] — the end of a `wait: { for }`, a place sought again. */
export function waitingUntil(at: Date): ActionOutcome {
  return { kind: 'waiting', wait: { kind: 'time', reference: null, wakeAt: at } };
}

/**
 * The line of the trail a delivery of [context] writes (plan 37, B-06, B-10): `workflow.delivered` on
 * the run, with [details] — never the body, the address or a header.
 */
export function deliveredEntry(
  context: ActionContext,
  details: WorkflowTrailEntry['details'],
  at: Date,
): WorkflowTrailEntry {
  return {
    userId: context.run.userId,
    kind: 'workflow.delivered',
    subjectId: context.run.id,
    subjectLabel: context.run.workflowName,
    details: { step: context.step.name, visit: context.visit, ...details },
    at,
  };
}
