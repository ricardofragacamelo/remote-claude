import { isRecord } from '@domain/shared';
import { autonomyOf } from '../value-objects/autonomy-profile';
import { gitPolicyOf } from '../value-objects/git-policy';
import { parseDuration } from '../value-objects/duration.value-object';
import type {
  FallbackRule,
  NextRule,
  ProfileResponderSettings,
  ProfileResponders,
  RunRetention,
  StepTarget,
  WorkflowDefinition,
  WorkflowInput,
  WorkflowStep,
  WorkflowTrigger,
} from '../value-objects/workflow-definition.value-object';
import type { IssuePath, WorkflowIssue } from '../value-objects/workflow-issue.value-object';
import {
  DEFAULT_MAX_VISITS,
  HOLD_FOR_FACTOR,
  resolveLimits,
} from '../value-objects/workflow-limits.value-object';
import type { WorkflowCeilings } from '../value-objects/workflow-limits.value-object';
import type { Condition } from './condition';

/** What building a definition needs from the installation. */
export interface DefinitionContext {
  /** The home of the user the backend runs as — what `~` means (§6.2). */
  readonly home: string;
  readonly ceilings: WorkflowCeilings;
}

/** The fields every step has, whatever its action (§6.5). */
const COMMON = new Set([
  'action',
  'next',
  'timeout',
  'maxVisits',
  'onError',
  'onExhausted',
  'notes',
  'remediations',
]);

/** The fields of an action that are durations, checked where they are written (S-10). */
const DURATION_FIELDS = ['for', 'deadline', 'respondWithin', 'debounce'];

/** The fields that name a folder, expanded from `~` when they are literal (S-11). */
const FOLDER_FIELDS = ['workspace'];

type Raw = Readonly<Record<string, unknown>>;

class Builder {
  readonly issues: WorkflowIssue[] = [];

  constructor(private readonly context: DefinitionContext) {}

  problem(path: IssuePath, messageKey: string, params: Raw = {}): void {
    this.issues.push({ path, messageKey, params });
  }

  duration(value: unknown, path: IssuePath): number | null {
    if (typeof value !== 'string') {
      return null;
    }
    const ms = parseDuration(value);
    if (ms === null) {
      this.problem(path, 'workflow.error.durationInvalid');
    }
    return ms;
  }

  /** A literal `~/…` as the home it means; a template, or a path without `~`, as it is. */
  folder(value: unknown, path: IssuePath): unknown {
    if (typeof value !== 'string' || !value.startsWith('~') || value.includes('{{')) {
      return value;
    }
    if (value !== '~' && !value.startsWith('~/')) {
      this.problem(path, 'workflow.error.pathInvalid');
      return value;
    }
    return `${this.context.home}${value.slice(1)}`;
  }

  fields(raw: Raw, path: IssuePath): Raw {
    const fields: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(raw)) {
      if (COMMON.has(key) || (key === 'steps' && isRecord(value))) {
        continue;
      }
      if (DURATION_FIELDS.includes(key)) {
        this.duration(value, [...path, key]);
      }
      fields[key] = FOLDER_FIELDS.includes(key) ? this.folder(value, [...path, key]) : value;
    }
    return fields;
  }

  steps(raw: Raw, path: IssuePath): ReadonlyMap<string, WorkflowStep> {
    const names = Object.keys(raw);
    return new Map(
      names.map((name, index) => [
        name,
        this.step(name, raw[name] as Raw, [...path, name], names[index + 1] ?? null),
      ]),
    );
  }

  /** A number of [field] the step writes past the installation's ceiling is a problem of the text. */
  private ceiling(raw: Raw, path: IssuePath, field: 'maxVisits' | 'maxIterations'): void {
    const value = raw[field];
    if (typeof value === 'number' && value > this.context.ceilings[field]) {
      this.problem([...path, field], 'workflow.error.aboveCeiling', {
        field,
        ceiling: this.context.ceilings[field],
      });
    }
  }

  /** A `holdFor` past {@link HOLD_FOR_FACTOR} times the installation's (plan 34, D-27, S-142). */
  private holdFor(raw: Raw, path: IssuePath): void {
    const held =
      raw['holdFor'] === undefined ? null : this.duration(raw['holdFor'], [...path, 'holdFor']);
    const ceiling = HOLD_FOR_FACTOR * this.context.ceilings.holdForMs;
    if (held !== null && held > ceiling) {
      this.problem([...path, 'holdFor'], 'workflow.error.aboveCeiling', {
        field: 'holdFor',
        ceiling,
      });
    }
  }

  step(name: string, raw: Raw, path: IssuePath, following: string | null): WorkflowStep {
    const children = raw['steps'];
    const maxVisits = raw['maxVisits'];
    this.ceiling(raw, path, 'maxVisits');
    // The iterations of a `repeat` (plan 34, S-31), under the same ceiling as the workflow's.
    this.ceiling(raw, path, 'maxIterations');
    this.holdFor(raw, path);

    return {
      name,
      action: String(raw['action']),
      fields: this.fields(raw, path),
      next: nextRule(raw['next'], following),
      timeoutMs: this.duration(raw['timeout'], [...path, 'timeout']),
      maxVisits: typeof maxVisits === 'number' ? maxVisits : DEFAULT_MAX_VISITS,
      maxVisitsSaid: typeof maxVisits === 'number',
      onError: fallback(raw['onError']),
      onExhausted: fallback(raw['onExhausted']),
      notes: typeof raw['notes'] === 'string' ? raw['notes'] : null,
      remediations: Array.isArray(raw['remediations'])
        ? raw['remediations'].map((entry) => String(entry))
        : null,
      children: isRecord(children) ? this.steps(children, [...path, 'steps']) : null,
      path,
    };
  }
}

function target(goto: unknown): StepTarget {
  return goto === 'end' ? { kind: 'end' } : { kind: 'step', step: String(goto) };
}

function nextRule(raw: unknown, following: string | null): NextRule {
  if (raw === undefined) {
    return {
      kind: 'target',
      target: following === null ? { kind: 'end' } : { kind: 'step', step: following },
    };
  }
  if (typeof raw === 'string') {
    return { kind: 'target', target: target(raw) };
  }
  if (Array.isArray(raw)) {
    return {
      kind: 'branches',
      branches: raw.map((entry: Raw) => ({
        when: isRecord(entry['when']) ? (entry['when'] as Condition) : null,
        target:
          typeof entry['fail'] === 'string'
            ? { kind: 'fail', reason: entry['fail'] }
            : target(entry['goto']),
      })),
    };
  }
  return { kind: 'target', target: { kind: 'fail', reason: String((raw as Raw)['fail']) } };
}

function fallback(raw: unknown): FallbackRule {
  if (isRecord(raw)) {
    return target(raw['goto']);
  }
  return raw === 'continue' ? 'continue' : 'fail';
}

/** The parameters of a manual run a text declares, in its order (§6.3). */
export function inputsOf(raw: unknown): WorkflowInput[] {
  return Object.entries(isRecord(raw) ? raw : {}).map(([name, spec]) => {
    const input = spec as Raw;
    return {
      name,
      type: String(input['type']),
      label: String(input['label']),
      defaultValue: input['default'] ?? null,
      options: Array.isArray(input['options']) ? input['options'].map(String) : [],
      required: input['required'] === true,
      example: typeof input['example'] === 'string' ? input['example'] : null,
    };
  });
}

/** What a `runs` of a workflow keeps (§7.5) — `null` when it says nothing (plan 33 reads it too). */
export function retentionOf(raw: unknown): RunRetention | null {
  const keep = isRecord(raw) ? raw['keep'] : undefined;
  if (typeof keep === 'number') {
    return { kind: 'count', count: keep };
  }
  return typeof keep === 'string' ? { kind: 'days', days: Number.parseInt(keep, 10) } : null;
}

/**
 * The definition a text that passed the schema says (B-05): the steps in the order of the text, the
 * first as the entry, `next` resolved — and the problems only reading it finds, each at its place: a
 * duration that is not one (S-10), a `~` that is not the user's own (S-11), a ceiling passed (S-41).
 */
export function buildDefinition(
  raw: Raw,
  context: DefinitionContext,
): { readonly definition: WorkflowDefinition; readonly issues: readonly WorkflowIssue[] } {
  const builder = new Builder(context);
  const given = isRecord(raw['limits']) ? (raw['limits'] as Raw) : undefined;
  const limits = resolveLimits(given, context.ceilings);
  const trigger = triggerOf(builder, raw['trigger'] as Raw);
  const steps = builder.steps(raw['steps'] as Raw, ['steps']);

  return {
    definition: {
      name: String(raw['name']),
      description: textOrNull(raw['description']),
      engine: textOrNull(raw['engine']),
      model: textOrNull(raw['model']),
      effort: textOrNull(raw['effort']),
      trigger,
      inputs: inputsOf(raw['inputs']),
      limits: limits.limits,
      limitsGiven: Object.keys(given ?? {}),
      notifyOn: Array.isArray(raw['notifyOn']) ? raw['notifyOn'].map(String) : [],
      verify: typeof raw['verify'] === 'string' ? raw['verify'] : null,
      autonomy: autonomyOf(raw['autonomy']),
      responders: respondersOf(raw['responders']),
      git: gitPolicyOf(raw['git']),
      runs: retentionOf(raw['runs']),
      steps,
      entry: [...steps.keys()][0] ?? '',
    },
    issues: [...builder.issues, ...limits.issues],
  };
}

function textOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

/** The trigger as written, with its folders expanded and its debounce checked. */
function triggerOf(builder: Builder, raw: Raw): WorkflowTrigger {
  const { on, where, ...rest } = raw;
  const fields: Record<string, unknown> = { ...rest };
  if (fields['debounce'] !== undefined) {
    builder.duration(fields['debounce'], ['trigger', 'debounce']);
  }
  if (fields['workspace'] !== undefined) {
    fields['workspace'] = builder.folder(fields['workspace'], ['trigger', 'workspace']);
  }
  const filter = isRecord(where) ? { ...where } : null;
  if (filter?.['workspace'] !== undefined) {
    filter['workspace'] = builder.folder(filter['workspace'], ['trigger', 'where', 'workspace']);
  }
  return { on: String(on), where: filter, fields };
}

/** One responder a workflow wrote over, its fields as the schema let them through — or `null`. */
function profileResponderOf(record: unknown): ProfileResponderSettings | null {
  if (!isRecord(record)) {
    return null;
  }
  const minimum = record['minConfidence'];
  return {
    ...(typeof record['engine'] === 'string' ? { engine: record['engine'] } : {}),
    ...(typeof record['prompt'] === 'string' ? { prompt: record['prompt'] } : {}),
    ...(minimum === 'low' || minimum === 'medium' || minimum === 'high'
      ? { minConfidence: minimum }
      : {}),
    ...(typeof record['model'] === 'string' ? { model: record['model'] } : {}),
    ...(typeof record['effort'] === 'string' ? { effort: record['effort'] } : {}),
  };
}

/** The architect and the reviewer of the profile, as `responders` writes them (plan 35, B-20). */
function respondersOf(raw: unknown): ProfileResponders {
  const record =
    typeof raw === 'object' && raw !== null ? (raw as Readonly<Record<string, unknown>>) : {};
  return {
    architect: profileResponderOf(record['architect']),
    reviewer: profileResponderOf(record['reviewer']),
  };
}
