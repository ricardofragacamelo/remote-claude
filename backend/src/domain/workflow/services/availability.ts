import { isRecord } from '@domain/shared';
import type { IssuePath, WorkflowIssue } from '../value-objects/workflow-issue.value-object';

/**
 * What the format knows, and what this installation runs (plan 32, D-07): the schema is born with
 * every action and trigger of the proposal, and the ones whose plan has not arrived are refused as
 * **unavailable** — never as unknown, and never as a step that runs doing nothing.
 */

/** What the format knows: each action, trigger and field, with the plan that brings it (`null`: this one). */
export interface WorkflowCatalogue {
  readonly actions: ReadonlyMap<string, number | null>;
  readonly triggers: ReadonlyMap<string, number | null>;
  /** Fields by dotted path (`autonomy`, `limits.maxIterations`, `output:handoff`) and their plan. */
  readonly fields: ReadonlyMap<string, number>;
}

/** What this installation runs: the actions and triggers with an executor, the plans whose fields it reads. */
export interface WorkflowAvailability {
  readonly actions: ReadonlySet<string>;
  readonly triggers: ReadonlySet<string>;
  readonly plans: ReadonlySet<number>;
  /**
   * Fields of a plan still arriving that already run (`output:handoff`, `limits.maxIterations`): a
   * plan of several phases turns its fields on as it brings them, before the whole plan is.
   */
  readonly fields?: ReadonlySet<string>;
}

/** What the check found, and the parts of the text the schema should not speak of again. */
export interface AvailabilityFindings {
  readonly issues: readonly WorkflowIssue[];
  /** Parts named by an unknown action or trigger: the schema's own complaint there would only repeat it. */
  readonly unknown: readonly IssuePath[];
}

type Raw = Readonly<Record<string, unknown>>;

class Check {
  readonly issues: WorkflowIssue[] = [];
  readonly unknown: IssuePath[] = [];

  constructor(
    private readonly catalogue: WorkflowCatalogue,
    private readonly available: WorkflowAvailability,
  ) {}

  field(name: string, path: IssuePath): void {
    const plan = this.catalogue.fields.get(name);
    if (
      plan !== undefined &&
      !this.available.plans.has(plan) &&
      this.available.fields?.has(name) !== true
    ) {
      this.issues.push({
        path,
        messageKey: 'workflow.error.fieldUnavailable',
        params: { field: name.replace(':handoff', ''), plan },
      });
    }
  }

  trigger(raw: unknown): void {
    const on = isRecord(raw) ? raw['on'] : undefined;
    if (typeof on !== 'string') {
      return;
    }
    if (!this.catalogue.triggers.has(on)) {
      this.issues.push({
        path: ['trigger', 'on'],
        messageKey: 'workflow.error.unknownTrigger',
        params: { trigger: on },
      });
      this.unknown.push(['trigger']);
    } else if (!this.available.triggers.has(on)) {
      this.issues.push({
        path: ['trigger', 'on'],
        messageKey: 'workflow.error.triggerUnavailable',
        params: { trigger: on, plan: this.catalogue.triggers.get(on) },
      });
    }
  }

  steps(raw: unknown, path: IssuePath): void {
    if (!isRecord(raw)) {
      return;
    }
    for (const [name, step] of Object.entries(raw)) {
      if (isRecord(step)) {
        this.step(step, [...path, name]);
      }
    }
  }

  private step(step: Raw, path: IssuePath): void {
    const action = step['action'];
    if (typeof action !== 'string') {
      return;
    }
    if (!this.catalogue.actions.has(action)) {
      this.issues.push({
        path: [...path, 'action'],
        messageKey: 'workflow.error.unknownAction',
        params: { action },
      });
      this.unknown.push(path);
      return;
    }
    if (!this.available.actions.has(action)) {
      this.issues.push({
        path: [...path, 'action'],
        messageKey: 'workflow.error.actionUnavailable',
        params: { action, plan: this.catalogue.actions.get(action) },
      });
    }
    if (step['output'] === 'handoff') {
      this.field('output:handoff', [...path, 'output']);
    }
    this.steps(step['steps'], [...path, 'steps']);
  }
}

/**
 * The actions, triggers and fields of [raw] the format does not know (S-14, S-15), and the ones
 * this installation does not run yet (S-237), each with its place.
 */
export function checkAvailability(
  raw: Raw,
  catalogue: WorkflowCatalogue,
  available: WorkflowAvailability,
): AvailabilityFindings {
  const check = new Check(catalogue, available);

  for (const key of Object.keys(raw)) {
    check.field(key, [key]);
  }
  if (isRecord(raw['limits'])) {
    for (const key of Object.keys(raw['limits'])) {
      check.field(`limits.${key}`, ['limits', key]);
    }
  }
  check.trigger(raw['trigger']);
  check.steps(raw['steps'], ['steps']);

  return { issues: check.issues, unknown: check.unknown };
}
