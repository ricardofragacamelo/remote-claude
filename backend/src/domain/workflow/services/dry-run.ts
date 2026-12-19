import { isRecord } from '@domain/shared';
import { evaluateCondition } from './condition';
import type { Condition, PatternMatcher } from './condition';
import { labelOf, listOf } from './batch-list';
import { interpolate } from './template';
import type { TemplateValueMissingError } from './template';
import type {
  FallbackRule,
  StepTarget,
  WorkflowDefinition,
  WorkflowStep,
} from '../value-objects/workflow-definition.value-object';
import { END_NODE, FAIL_NODE } from '../value-objects/workflow-graph.value-object';
import { WorkflowDryRunStepLimitError } from '../errors/workflow-dry-run-step-limit.error';
import { WorkflowDryRunUnknownStepError } from '../errors/workflow-dry-run-unknown-step.error';
import { stepsBefore } from './data-scope';
import { loopsAround } from './step-index';

/** How a branch was chosen in a dry-run (plan 36, D-12). */
export type DecidedBy = 'flow' | 'condition' | 'example' | 'choice' | 'first';

/** One step a dry-run went through. */
export interface DryRunStep {
  readonly index: number;
  readonly step: string;
  readonly action: string;
  readonly loop: string | null;
  readonly item: number | null;
  readonly label: string | null;
  readonly visit: number;
  readonly prompt: string | null;
  readonly next: string | null;
  readonly decidedBy: DecidedBy | null;
  readonly errors: readonly {
    readonly messageKey: string;
    readonly params: Record<string, unknown>;
  }[];
  /** It failed because the test said so (plan 42, D-01) — never a real failure. */
  readonly simulated: boolean;
  /** What a delivery that failed in the simulation was answered with (plan 42, D-17). */
  readonly remediation: DeliveryRemediation | null;
}

/** The answers a delivery that failed in a dry-run is asked for, in the order of their branch. */
export const DELIVERY_REMEDIATIONS = ['retry', 'ignoreAndContinue'] as const;

export type DeliveryRemediation = (typeof DELIVERY_REMEDIATIONS)[number];

/** The actions that deliver outside: their failure is a `deliveryFailed` a person remediates. */
const DELIVERY_ACTIONS: ReadonlySet<string> = new Set(['email.send', 'webhook.call']);

/** A branch the person may pick where the dry-run stopped. */
export interface DryRunOption {
  readonly branch: number;
  readonly to: string;
  readonly condition: string | null;
  readonly remediation: DeliveryRemediation | null;
}

/** What a dry-run came to (plan 36, B-20). */
export interface DryRunResult {
  readonly status: 'finished' | 'pending';
  readonly path: readonly DryRunStep[];
  readonly pending: {
    readonly kind: 'branch' | 'remediation';
    readonly key: string;
    readonly step: string;
    readonly options: readonly DryRunOption[];
    /** The references the condition reads that have no value — each answerable with one. */
    readonly missing: readonly string[];
  } | null;
  readonly end: 'end' | 'fail' | null;
  readonly reason: string | null;
  readonly edges: readonly string[];
  readonly batches: readonly {
    readonly loop: string;
    readonly labels: readonly string[];
  }[];
}

/** What a dry-run is asked with. */
export interface DryRunRequest {
  readonly inputs: Readonly<Record<string, unknown>>;
  /** The branches chosen before, by the key of the place they were asked at. */
  readonly choices: ReadonlyMap<string, number>;
  readonly firstBranch: boolean;
  /** The values given for references no `example` fills, by the reference (plan 42, D-02). */
  readonly values: ReadonlyMap<string, unknown>;
  /** The step it begins at — `null` for the entry (plan 42, D-01). */
  readonly from: string | null;
  /** The steps that fail in the simulation (plan 42, D-01). */
  readonly failures: ReadonlySet<string>;
  /** The most steps it goes through before giving up (S-103). */
  readonly stepLimit: number;
  readonly matcher: PatternMatcher;
  /** The summary of a condition, the one the drawing shows (D-19). */
  readonly summary: (condition: Condition) => string;
}

/** The text a step would send: a session's prompt, a notice's message, a decision's title. */
const TEXT_FIELDS = ['prompt', 'message', 'title', 'body', 'subject', 'context'] as const;

/** Where the run is inside its loops: the batch of each, read by the templates of the steps inside. */
interface Frame {
  readonly loop: string | null;
  readonly item: number | null;
  readonly label: string | null;
  readonly scope: Readonly<Record<string, unknown>>;
}

const TOP: Frame = { loop: null, item: null, label: null, scope: {} };

/** How a list of steps ended: at its end, failed, pending a choice, or leaving for another step. */
type Ending =
  | { readonly kind: 'end' }
  | { readonly kind: 'fail'; readonly reason: string }
  | { readonly kind: 'pending' };

/** The first value of a field of the step's output schema that has an `example` (D-12). */
function examplesOf(step: WorkflowStep): Readonly<Record<string, unknown>> | null {
  const output = step.fields['output'];
  const schema = isRecord(output) ? output['schema'] : undefined;
  if (!isRecord(schema)) {
    return null;
  }
  const examples: Record<string, unknown> = {};
  for (const [name, field] of Object.entries(schema)) {
    if (isRecord(field) && field['example'] !== undefined) {
      examples[name] = field['example'];
    }
  }
  return Object.keys(examples).length === 0 ? null : examples;
}

/** The batches of a `foreach`: the list it writes, or the one a template of it reads — none otherwise. */
function itemsOf(step: WorkflowStep, scope: Readonly<Record<string, unknown>>): readonly unknown[] {
  const items = step.fields['items'];
  if (Array.isArray(items)) {
    return items;
  }
  const read = listOf(String(items), scope);
  return 'values' in read ? read.values : [];
}

/** The batches of a container: the turn of a `repeat`, the list of a `foreach` — one when a test goes in. */
function batchValues(
  step: WorkflowStep,
  scope: Readonly<Record<string, unknown>>,
  inside: boolean,
): readonly unknown[] {
  const read = step.action === 'repeat' ? [null] : itemsOf(step, scope);
  return inside && read.length === 0 ? [null] : read;
}

/** Where a batch of [step] runs: its place, its label, and what its templates read of it. */
function batchFrame(
  step: WorkflowStep,
  frame: Frame,
  index: number,
  value: unknown,
  label: string | null,
): Frame {
  const alias = step.fields['as'];
  return {
    loop: step.name,
    item: index,
    label,
    scope: {
      ...frame.scope,
      item: { index, number: index + 1, label, value },
      ...(typeof alias === 'string' ? { [alias]: value ?? label } : {}),
      ...(step.action === 'repeat' ? { iteration: index + 1 } : {}),
    },
  };
}

/** Where [step] goes when nothing decides between its branches: its target, or its first branch. */
function firstTarget(step: WorkflowStep): StepTarget {
  return step.next.kind === 'target'
    ? step.next.target
    : (step.next.branches[0]?.target ?? { kind: 'end' });
}

/** The question of the remediation of a delivery that failed in the simulation (D-17). */
function remediationAsked(step: WorkflowStep, key: string, to: string): DryRunResult['pending'] {
  return {
    kind: 'remediation',
    key,
    step: step.name,
    options: DELIVERY_REMEDIATIONS.map((each, branch) => ({
      branch,
      to,
      condition: null,
      remediation: each,
    })),
    missing: [],
  };
}

/**
 * A run of a workflow simulated (plan 36, B-20; proposal §16.2): the steps it would go through, batch
 * by batch, with the text each would send interpolated — and **no** effect: no session, no notice, no
 * run, no trail. A condition on an output nobody produced is decided by the `example` of the output's
 * schema; without one, the dry-run stops there and asks which branch (D-12) — unless the person said
 * "always the first". A loop keeps its `maxVisits`; a ceiling of steps stops what the validation let
 * through (S-103).
 */
class DryRun {
  private readonly path: DryRunStep[] = [];
  private readonly batches: { loop: string; labels: string[] }[] = [];
  private readonly outputs: Record<string, unknown> = {};
  /** How each step that ran came out — `succeeded` unless the test failed or skipped it. */
  private readonly statuses = new Map<string, 'succeeded' | 'failed' | 'skipped'>();
  private pending: DryRunResult['pending'] = null;
  private readonly lists = new Map<string, ReadonlyMap<string, WorkflowStep>>();
  /** Where a test from a step goes in: the loops around it, outermost first, then the step itself. */
  private readonly resume: string[] = [];

  constructor(
    private readonly definition: WorkflowDefinition,
    private readonly request: DryRunRequest,
  ) {
    const place = (steps: ReadonlyMap<string, WorkflowStep>): void => {
      for (const step of steps.values()) {
        this.lists.set(step.name, steps);
        if (step.children !== null) {
          place(step.children);
        }
      }
    };
    place(definition.steps);
    for (const name of [...(request.from === null ? [] : [request.from]), ...request.failures]) {
      if (!this.lists.has(name)) {
        throw new WorkflowDryRunUnknownStepError(name);
      }
    }
    if (request.from !== null) {
      this.beginAt(request.from);
    }
  }

  /**
   * A test from [from] (plan 42, D-02): the steps that may run before it count as run, their outputs
   * from the `example` of their schema — a reference with none stops at the question of always —, and
   * the walk goes in through each loop around it, at its first batch.
   */
  private beginAt(from: string): void {
    for (const step of stepsBefore(this.definition, from)) {
      this.outputs[step.name] = examplesOf(step) ?? {};
    }
    const loops = loopsAround(this.definition, from).map((loop) => loop.name);
    this.resume.push(...loops.reverse(), from);
  }

  run(): DryRunResult {
    const entry = this.resume.shift() ?? this.definition.entry;
    const ending = this.list(this.definition.steps, entry, TOP);
    return {
      status: ending.kind === 'pending' ? 'pending' : 'finished',
      path: this.path,
      pending: this.pending,
      end: ending.kind === 'pending' ? null : ending.kind,
      reason: ending.kind === 'fail' ? ending.reason : null,
      edges: this.walked(ending),
      batches: this.batches,
    };
  }

  /** The links the run went along, as `from>to` — two steps in a row, then the end it reached. */
  private walked(ending: Ending): string[] {
    const pairs = this.path
      .slice(1)
      .map((step, index) => `${this.path[index]?.step ?? ''}>${step.step}`);
    const last = this.path.at(-1);
    if (last !== undefined && ending.kind !== 'pending') {
      pairs.push(`${last.step}>${ending.kind === 'end' ? END_NODE : FAIL_NODE}`);
    }
    return [...new Set(pairs)];
  }

  private scope(frame: Frame): Readonly<Record<string, unknown>> {
    const steps: Record<string, unknown> = {};
    for (const name of new Set([...Object.keys(this.outputs), ...this.statuses.keys()])) {
      steps[name] = {
        status: this.statuses.get(name) ?? 'succeeded',
        output: this.outputs[name] ?? {},
      };
    }
    return withValues(this.request.values, {
      inputs: this.request.inputs,
      trigger: { on: this.definition.trigger.on },
      steps,
      run: { id: 'dry-run', depth: 0, handoffs: [] },
      remediation: { guidance: null },
      workflow: { name: this.definition.name, version: 0 },
      now: '1970-01-01T00:00:00.000Z',
      ...frame.scope,
    });
  }

  /** Goes through a list of steps from [entry] until it ends, fails or stops for a choice. */
  private list(steps: ReadonlyMap<string, WorkflowStep>, entry: string, frame: Frame): Ending {
    const visits = new Map<string, number>();
    let name: string | null = entry;
    while (name !== null) {
      // Every name the walk reaches is one of this list: `go` ends the list for any other.
      const step = steps.get(name) as WorkflowStep;
      const visit = (visits.get(name) ?? 0) + 1;
      visits.set(name, visit);
      if (visit > step.maxVisits) {
        const exhausted = this.fallback(step, step.onExhausted, steps);
        if (typeof exhausted !== 'string') {
          return exhausted;
        }
        name = exhausted;
        continue;
      }
      const outcome = this.step(step, visit, frame);
      if (typeof outcome !== 'string' && outcome !== null) {
        return outcome;
      }
      name = outcome;
    }
    return { kind: 'end' };
  }

  /** Where a fallback leads: a step of the list, the end, or a failure. */
  private fallback(
    step: WorkflowStep,
    rule: FallbackRule,
    steps: ReadonlyMap<string, WorkflowStep>,
  ): Ending | string {
    if (rule === 'fail') {
      return { kind: 'fail', reason: step.name };
    }
    const target: StepTarget =
      rule === 'continue'
        ? step.next.kind === 'target'
          ? step.next.target
          : { kind: 'end' }
        : rule;
    return this.go(target, steps);
  }

  private go(target: StepTarget, steps: ReadonlyMap<string, WorkflowStep>): Ending | string {
    if (target.kind === 'end') {
      return { kind: 'end' };
    }
    if (target.kind === 'fail') {
      return { kind: 'fail', reason: target.reason };
    }
    return steps.has(target.step) ? target.step : { kind: 'end' };
  }

  /** One step: recorded with its text, run inside when it is a container, and where it goes next. */
  private step(step: WorkflowStep, visit: number, frame: Frame): Ending | string | null {
    if (this.path.length >= this.request.stepLimit) {
      throw new WorkflowDryRunStepLimitError(this.request.stepLimit);
    }
    const scope = this.scope(frame);
    const errors: DryRunStep['errors'][number][] = [];
    const prompt = this.text(step, scope, errors);
    const record: DryRunStep = {
      index: this.path.length,
      step: step.name,
      action: step.action,
      loop: frame.loop,
      item: frame.item,
      label: frame.label,
      visit,
      prompt,
      next: null,
      decidedBy: null,
      errors,
      simulated: false,
      remediation: null,
    };
    this.path.push(record);
    if (this.request.failures.has(step.name)) {
      return this.failure(step, { ...record, simulated: true }, visit, frame);
    }
    if (step.children !== null) {
      const inside = this.container(step, scope, frame);
      if (inside !== null) {
        return inside;
      }
    }
    this.outputs[step.name] = examplesOf(step) ?? {};
    return this.next(step, record, visit, frame);
  }

  private text(
    step: WorkflowStep,
    scope: Readonly<Record<string, unknown>>,
    errors: DryRunStep['errors'][number][],
  ): string | null {
    const field = TEXT_FIELDS.find((name) => typeof step.fields[name] === 'string');
    if (field === undefined) {
      return null;
    }
    try {
      return interpolate(String(step.fields[field]), scope);
    } catch (error) {
      // `interpolate` fails only with a path that has no value.
      errors.push({
        messageKey: 'workflow.dryRun.pathMissing',
        params: { path: (error as TemplateValueMissingError).path },
      });
      return String(step.fields[field]);
    }
  }

  /** The batches of a `foreach`, or the turns of a `repeat`, each a run of the steps inside (S-96). */
  private container(
    step: WorkflowStep,
    scope: Readonly<Record<string, unknown>>,
    frame: Frame,
  ): Ending | null {
    const children = step.children as ReadonlyMap<string, WorkflowStep>;
    // The format gives every container one step at least.
    const first = [...children.keys()][0] as string;
    // A test from a step inside goes in at the first batch, there even with no list to read (S-11).
    const inside = this.resume[0] !== undefined && children.has(this.resume[0]);
    const values = batchValues(step, scope, inside);
    const labels = values.map((value, index) =>
      value === null ? String(index + 1) : labelOf(value),
    );
    this.batches.push({ loop: step.name, labels });
    for (const [index, value] of values.entries()) {
      const inner = batchFrame(step, frame, index, value, labels[index] ?? null);
      const entry = index === 0 && inside ? (this.resume.shift() as string) : first;
      const ending = this.list(children, entry, inner);
      if (ending.kind !== 'end') {
        return ending;
      }
    }
    return null;
  }

  /** Where a step goes: its target, or the branch its conditions — or an example, or a choice — pick. */
  private next(
    step: WorkflowStep,
    record: DryRunStep,
    visit: number,
    frame: Frame,
  ): Ending | string | null {
    const steps = this.listOf(step);
    if (step.next.kind === 'target') {
      return this.taken(record, step.next.target, 'flow', steps);
    }
    const scope = this.scope(frame);
    for (const [index, branch] of step.next.branches.entries()) {
      if (branch.when === null) {
        return this.taken(record, branch.target, 'condition', steps);
      }
      const outcome = evaluateCondition(branch.when, scope, this.request.matcher);
      const missing = outcome.notes
        .filter((note) => note.reason === 'missing')
        .map((note) => note.path);
      if (missing.length === 0) {
        if (outcome.value) {
          return this.taken(
            record,
            branch.target,
            examplesOf(step) === null ? 'condition' : 'example',
            steps,
          );
        }
        continue;
      }
      return this.choose(step, record, visit, frame, index, [...new Set(missing)].slice(0, 20));
    }
    return { kind: 'end' };
  }

  /** A condition no value decides: the choice already made, the first branch, or a stop to ask. */
  private choose(
    step: WorkflowStep,
    record: DryRunStep,
    visit: number,
    frame: Frame,
    from: number,
    missing: readonly string[],
  ): Ending | string | null {
    const branches = step.next.kind === 'branches' ? step.next.branches : [];
    const key = `${step.name}/${frame.item === null ? '-' : String(frame.item)}/${String(visit)}`;
    const chosen = this.request.choices.get(key) ?? (this.request.firstBranch ? from : undefined);
    const branch = chosen === undefined ? undefined : branches[chosen];
    if (branch !== undefined) {
      return this.taken(
        record,
        branch.target,
        this.request.choices.has(key) ? 'choice' : 'first',
        this.listOf(step),
      );
    }
    this.pending = {
      kind: 'branch',
      key,
      step: step.name,
      options: branches.slice(from).map((each, offset) => ({
        branch: from + offset,
        to: this.nodeOf(each.target),
        condition: each.when === null ? null : this.request.summary(each.when),
        remediation: null,
      })),
      missing,
    };
    return { kind: 'pending' };
  }

  private nodeOf(target: StepTarget): string {
    if (target.kind === 'step') {
      return target.step;
    }
    return target.kind === 'end' ? END_NODE : FAIL_NODE;
  }

  private taken(
    record: DryRunStep,
    target: StepTarget,
    decidedBy: DecidedBy,
    steps: ReadonlyMap<string, WorkflowStep>,
  ): Ending | string | null {
    const to = this.nodeOf(target);
    this.path[record.index] = { ...record, next: to, decidedBy };
    return this.go(target, steps);
  }

  /**
   * A step the test fails (plan 42, D-01; the engine's `failStep`): its `onError` when it goes on; the
   * remediation asked when it delivers (D-17); `retry` among its remediations tries it again — until
   * its visits run out, then `onExhausted` —; otherwise the run fails there.
   */
  private failure(
    step: WorkflowStep,
    record: DryRunStep,
    visit: number,
    frame: Frame,
  ): Ending | string | null {
    this.path[record.index] = record;
    this.statuses.set(step.name, 'failed');
    const steps = this.listOf(step);
    if (step.onError !== 'fail') {
      return step.onError === 'continue'
        ? this.next(step, record, visit, frame)
        : this.taken(record, step.onError, 'flow', steps);
    }
    if (DELIVERY_ACTIONS.has(step.action)) {
      return this.remediate(step, record, visit, frame);
    }
    const again = step.remediations?.includes('retry') ?? false;
    const target: StepTarget = again
      ? { kind: 'step', step: step.name }
      : { kind: 'fail', reason: step.name };
    return this.taken(record, target, 'flow', steps);
  }

  /** A delivery the test failed (D-17): the remediation chosen, "always the first", or the question. */
  private remediate(
    step: WorkflowStep,
    record: DryRunStep,
    visit: number,
    frame: Frame,
  ): Ending | string | null {
    const key = `${step.name}/${frame.item === null ? '-' : String(frame.item)}/${String(visit)}/remediation`;
    const chosen = this.request.choices.get(key) ?? (this.request.firstBranch ? 0 : undefined);
    const remediation = chosen === undefined ? undefined : DELIVERY_REMEDIATIONS[chosen];
    if (remediation === undefined) {
      this.pending = remediationAsked(step, key, this.nodeOf(firstTarget(step)));
      return { kind: 'pending' };
    }
    const answered = { ...record, remediation };
    const retried = remediation === 'retry';
    this.path[record.index] = answered;
    this.statuses.set(step.name, retried ? 'succeeded' : 'skipped');
    this.outputs[step.name] = retried ? (examplesOf(step) ?? {}) : {};
    return this.next(step, answered, visit, frame);
  }

  /** The list of steps [step] is in. */
  private listOf(step: WorkflowStep): ReadonlyMap<string, WorkflowStep> {
    return this.lists.get(step.name) as ReadonlyMap<string, WorkflowStep>;
  }
}

/** [scope] with each value a person gave put at its reference (plan 42, D-02). */
function withValues(
  values: ReadonlyMap<string, unknown>,
  scope: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> {
  if (values.size === 0) {
    return scope;
  }
  const root = structuredClone(scope) as Record<string, unknown>;
  for (const [reference, value] of values) {
    const names = reference.split('.');
    let node = root;
    for (const name of names.slice(0, -1)) {
      const child = node[name];
      node[name] = isRecord(child) ? { ...child } : {};
      node = node[name] as Record<string, unknown>;
    }
    node[names.at(-1) as string] = value;
  }
  return root;
}

/**
 * A value a person typed for a reference, read the way the YAML of a workflow would read it: a
 * boolean, a number, `null`, or the text — with its quotes taken off when it is quoted.
 */
export function scalarOf(text: string): unknown {
  const trimmed = text.trim();
  const words: Readonly<Record<string, unknown>> = {
    true: true,
    false: false,
    null: null,
    '~': null,
  };
  if (Object.hasOwn(words, trimmed)) {
    return words[trimmed];
  }
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    return Number(trimmed);
  }
  const quoted = /^(["'])(.*)\1$/s.exec(trimmed);
  return quoted === null ? text : quoted[2];
}

/** A dry-run of [definition] with [request] (plan 36, B-20). Pure: the same request, the same result (S-106). */
export function dryRun(definition: WorkflowDefinition, request: DryRunRequest): DryRunResult {
  return new DryRun(definition, request).run();
}
