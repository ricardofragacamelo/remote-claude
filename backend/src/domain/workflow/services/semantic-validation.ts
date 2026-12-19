import type { EngineCapabilities } from '@domain/engine';
import { KNOWN_TOOL_KINDS } from '@domain/engine';
import { isRecord } from '@domain/shared';
import { parseDuration } from '../value-objects/duration.value-object';
import type {
  WorkflowDefinition,
  WorkflowStep,
} from '../value-objects/workflow-definition.value-object';
import type {
  IssuePath,
  WorkflowFindings,
  WorkflowIssue,
} from '../value-objects/workflow-issue.value-object';
import type { WorkflowCeilings } from '../value-objects/workflow-limits.value-object';
import { ANSWER_ACTIONS, checkAnswerStep } from './answer-actions';
import { comparisonsOf, PATTERN_MAX_LENGTH } from './condition';
import type { Condition, PatternMatcher } from './condition';
import { FlowGraph, namedTargets } from './flow-graph';
import { dependenciesOf } from './item-dependencies';
import { CONTENT_FIELDS, readsWebhookBody, webhookBodyWithoutOptIn } from './delivery-content';
import { checkEmailStep } from './mail-actions';
import type { MailSnapshot } from './mail-actions';
import { checkWebhookStep, webhookStepsOf } from './webhook-actions';
import type { WebhookTarget } from './webhook-actions';
import { maxFiresPerHour, parseSchedule, scheduleWhereProblems } from './schedule';
import { analyzeTemplate, TEMPLATE_ROOTS } from './template';
import { fieldNames } from './value-path';

/**
 * The validation the schema cannot do (proposal §6.10; plan 32, B-09): the flow, the templates, the
 * engines and their capabilities, the folders and the ceilings of **this** installation.
 */

/** What the validation needs to know of the installation, gathered before it runs. */
export interface InstallationSnapshot {
  /** The engines registered here, with what each can do. */
  readonly engines: ReadonlyMap<string, EngineCapabilities>;
  /** The engine a session opens on when the workflow names none. */
  readonly defaultEngine: string;
  readonly ceilings: WorkflowCeilings;
  /** Every literal folder of the workflow, and whether the allowlist lets the user open it. */
  readonly workspaces: ReadonlyMap<string, boolean>;
  readonly matcher: PatternMatcher;
  /**
   * The mail of this installation and of the owner (plan 37, B-06) — read only when the workflow has
   * an `email.send`. Absent, the mail is off.
   */
  readonly mail?: MailSnapshot;
  /**
   * The entries of the `webhooks:` section the owner may use (plan 37, B-10) — read only when the
   * workflow has a `webhook.call`. Absent, none.
   */
  readonly webhooks?: readonly WebhookTarget[];
}

/** The kinds whose call has a canonical target the adapter extracts — a path, a command (D-23). */
const FILE_KINDS = new Set(['file.read', 'file.edit', 'file.write', 'file.delete', 'file.move']);

/** The actions a workflow under `permission.requested` may have: it only warns (§12). */
const NOTICE_ACTIONS = new Set(['notify', 'email.send', 'webhook.call']);

/** The window a folder's changes are gathered in (D-09). */
const DEBOUNCE_MIN_MS = 1_000;
const DEBOUNCE_MAX_MS = 60_000;

/** The keys of a `where` that are not paths: the folder, the origin and the kind (§6.4). */
export const WHERE_SHORTCUTS = new Set(['workspace', 'session.origin', 'kind']);

/** The roots a path inside a `foreach` or a `repeat` may start at, besides the usual ones. */
const LOOP_ROOTS = ['item', 'iteration'];

/** The choices of a profile an agent answers (plan 35, B-20). */
const AGENT_CHOICES: ReadonlySet<string> = new Set(['responder', 'reviewer', 'reviewerThenHuman']);

class Findings {
  readonly errors: WorkflowIssue[] = [];
  readonly warnings: WorkflowIssue[] = [];

  error(path: IssuePath, messageKey: string, params: Readonly<Record<string, unknown>> = {}): void {
    this.errors.push({ path, messageKey, params });
  }

  warning(path: IssuePath, messageKey: string, params: Readonly<Record<string, unknown>>): void {
    this.warnings.push({ path, messageKey, params });
  }
}

/** One list of steps, and what it is nested in. */
interface Flow {
  readonly steps: ReadonlyMap<string, WorkflowStep>;
  readonly graph: FlowGraph;
  /** The steps of the outer flows that run before this one — readable from inside it. */
  readonly outerBefore: ReadonlySet<string>;
  readonly roots: readonly string[];
}

/** Every string inside [value], with its path. */
function stringsIn(value: unknown, path: IssuePath): { text: string; path: IssuePath }[] {
  if (typeof value === 'string') {
    return [{ text: value, path }];
  }
  if (Array.isArray(value)) {
    return value.flatMap((entry, index) => stringsIn(entry, [...path, index]));
  }
  if (isRecord(value)) {
    return Object.entries(value).flatMap(([key, entry]) => stringsIn(entry, [...path, key]));
  }
  return [];
}

class Validator {
  readonly findings = new Findings();
  /** The list of steps being checked — a condition reads what runs before its step in it. */
  private currentFlow: Flow | undefined;
  private readonly allNames = new Map<string, IssuePath[]>();
  /** The `webhook.call` steps — whose `body` a later step reads only with `includeContent` (D-12). */
  private readonly webhookSteps: ReadonlySet<string>;

  constructor(
    private readonly definition: WorkflowDefinition,
    private readonly snapshot: InstallationSnapshot,
  ) {
    this.webhookSteps = webhookStepsOf(definition);
  }

  run(): WorkflowFindings {
    this.collectNames(this.definition.steps);
    this.uniqueNames();
    this.flow({
      steps: this.definition.steps,
      graph: new FlowGraph(this.definition.steps),
      outerBefore: new Set(),
      roots: TEMPLATE_ROOTS,
    });
    this.trigger();
    this.cost();
    this.profile();
    return { errors: this.findings.errors, warnings: this.findings.warnings };
  }

  private collectNames(steps: ReadonlyMap<string, WorkflowStep>): void {
    for (const step of steps.values()) {
      this.allNames.set(step.name, [...(this.allNames.get(step.name) ?? []), step.path]);
      if (step.children !== null) {
        this.collectNames(step.children);
      }
    }
  }

  /** A step's name is one in the whole workflow, sub-flows included (S-234). */
  private uniqueNames(): void {
    for (const [name, paths] of this.allNames) {
      if (paths.length > 1) {
        for (const path of paths) {
          this.findings.error(path, 'workflow.error.stepNameDuplicate', { step: name });
        }
      }
    }
  }

  private flow(flow: Flow): void {
    const outer = this.currentFlow;
    this.currentFlow = flow;
    const reachable = flow.graph.reachable();
    for (const step of flow.steps.values()) {
      if (!reachable.has(step.name)) {
        this.findings.error(step.path, 'workflow.error.unreachable', { step: step.name });
      }
      this.targets(step, flow);
      this.branches(step);
      this.templates(step, flow);
      this.action(step);
      if (step.children !== null) {
        const before = new Set([...flow.outerBefore, ...flow.graph.before(step.name)]);
        const alias = typeof step.fields['as'] === 'string' ? [step.fields['as']] : [];
        this.flow({
          steps: step.children,
          graph: new FlowGraph(step.children),
          outerBefore: before,
          // A loop inside a loop reads the `as` of every loop around it (plan 34).
          roots: [...new Set([...flow.roots, ...LOOP_ROOTS, ...alias])],
        });
      }
    }
    this.currentFlow = flow;
    this.loops(flow);
    this.currentFlow = outer;
  }

  private targets(step: WorkflowStep, flow: Flow): void {
    for (const named of namedTargets(step)) {
      if (!flow.steps.has(named.step)) {
        this.findings.error([...step.path, named.field], 'workflow.error.gotoUnknown', {
          step: named.step,
        });
      }
    }
  }

  /** Only the last branch may lack a `when`: it is the otherwise (S-26). */
  private branches(step: WorkflowStep): void {
    if (step.next.kind !== 'branches') {
      return;
    }
    const last = step.next.branches.length - 1;
    step.next.branches.forEach((branch, index) => {
      if (branch.when === null && index !== last) {
        this.findings.error([...step.path, 'next', index], 'workflow.error.otherwiseNotLast');
      }
      if (branch.when !== null) {
        this.condition(branch.when, [...step.path, 'next', index, 'when'], step, true);
      }
    });
  }

  /** A loop needs a step of it to say how many visits it takes (S-31). */
  private loops(flow: Flow): void {
    for (const cycle of flow.graph.cycles()) {
      const bounded = cycle.some((name) => {
        const step = flow.steps.get(name);
        return step !== undefined && step.maxVisitsSaid && step.maxVisits > 1;
      });
      const first = flow.steps.get(cycle[0] ?? '');
      if (!bounded && first !== undefined) {
        this.findings.error(first.path, 'workflow.error.cycleWithoutMaxVisits', {
          steps: cycle.join(', '),
        });
      }
    }
  }

  private readable(step: WorkflowStep, flowOf: Flow, itself: boolean): ReadonlySet<string> {
    const before = new Set([...flowOf.outerBefore, ...flowOf.graph.before(step.name)]);
    if (itself) {
      before.add(step.name);
      // The `until` of a `repeat` is looked at after each iteration: its own steps have run (S-28).
      for (const name of subFlowNames(step)) {
        before.add(name);
      }
    }
    return before;
  }

  private templates(step: WorkflowStep, flow: Flow): void {
    const readable = this.readable(step, flow, false);
    for (const found of stringsIn(step.fields, step.path)) {
      if (!found.text.includes('{{') && !found.text.includes('}}')) {
        continue;
      }
      const analysis = analyzeTemplate(found.text);
      for (const problem of analysis.problems) {
        this.findings.error(found.path, problem.messageKey, problem.params);
      }
      for (const expression of analysis.expressions) {
        this.pathRead(fieldNames(expression.path), found.path, readable, flow.roots);
      }
    }
    if (step.action === 'notify') {
      this.noContent(step);
    }
  }

  private pathRead(
    names: readonly string[],
    at: IssuePath,
    readable: ReadonlySet<string>,
    roots: readonly string[],
  ): void {
    const [root, stepName] = names;
    if (root === undefined || !roots.includes(root)) {
      this.findings.error(at, 'workflow.error.templatePathInvalid', { path: names.join('.') });
      return;
    }
    if (root !== 'steps' || stepName === undefined) {
      return;
    }
    if (!this.allNames.has(stepName)) {
      this.findings.error(at, 'workflow.error.templateStepUnknown', { step: stepName });
    } else if (!readable.has(stepName)) {
      this.findings.error(at, 'workflow.error.templateStepNotBefore', { step: stepName });
    }
  }

  /** A notice never carries what the agent said (S-38). */
  private noContent(step: WorkflowStep): void {
    const message = step.fields['message'];
    if (typeof message !== 'string') {
      return;
    }
    for (const expression of analyzeTemplate(message).expressions) {
      const names = fieldNames(expression.path);
      if (CONTENT_FIELDS.has(names.at(-1) ?? '') || readsWebhookBody(names, this.webhookSteps)) {
        this.findings.error([...step.path, 'message'], 'workflow.error.notifyContent', {
          path: names.join('.'),
        });
      }
    }
  }

  private condition(
    condition: Condition,
    at: IssuePath,
    step: WorkflowStep | null,
    itself: boolean,
  ): void {
    for (const comparison of comparisonsOf(condition)) {
      if (comparison.operator === 'matches') {
        this.pattern(String(comparison.operand), at);
      }
      if (step !== null && this.currentFlow !== undefined && comparison.names?.[0] === 'steps') {
        this.pathRead(
          comparison.names,
          at,
          this.readable(step, this.currentFlow, itself),
          this.currentFlow.roots,
        );
      }
    }
  }

  /** A pattern of linear time, and of bounded length (D-06, S-27, S-235). */
  private pattern(pattern: string, at: IssuePath): void {
    if (pattern.length > PATTERN_MAX_LENGTH) {
      this.findings.error(at, 'workflow.error.patternTooLong', { max: PATTERN_MAX_LENGTH });
    } else if (!this.snapshot.matcher.accepts(pattern)) {
      this.findings.error(at, 'workflow.error.patternInvalid', { pattern });
    }
  }

  private engineOf(step: WorkflowStep | null): string {
    const own = step === null ? undefined : step.fields['engine'];
    return typeof own === 'string' ? own : (this.definition.engine ?? this.snapshot.defaultEngine);
  }

  private capabilities(engine: string, at: IssuePath): EngineCapabilities | null {
    const capabilities = this.snapshot.engines.get(engine);
    if (capabilities === undefined) {
      this.findings.error(at, 'workflow.error.engineUnknown', { engine });
      return null;
    }
    return capabilities;
  }

  private action(step: WorkflowStep): void {
    if (step.action === 'session.start') {
      this.sessionStart(step);
    }
    this.issues(step.action === 'email.send' ? checkEmailStep(step, this.snapshot.mail) : []);
    this.issues(
      step.action === 'webhook.call' ? checkWebhookStep(step, this.snapshot.webhooks) : [],
    );
    this.issues(webhookBodyWithoutOptIn(step, this.webhookSteps));
    this.answer(step);
    this.chainedWork(step);
    if (step.action === 'repeat' && isRecord(step.fields['until'])) {
      this.condition(step.fields['until'] as Condition, [...step.path, 'until'], step, true);
    }
    if (this.definition.trigger.on === 'permission.requested' && !NOTICE_ACTIONS.has(step.action)) {
      this.findings.error([...step.path, 'action'], 'workflow.error.actionNotForTrigger', {
        action: step.action,
        trigger: this.definition.trigger.on,
      });
    }
  }

  private issues(issues: readonly WorkflowIssue[]): void {
    for (const issue of issues) {
      this.findings.error(issue.path, issue.messageKey, issue.params);
    }
  }

  /**
   * A line of the profile written over to an agent — the architect, the reviewer — needs an engine
   * that answers in a fixed shape (plan 35, B-20, S-100): without it, that line would never answer.
   */
  private profile(): void {
    const engine = this.engineOf(null);
    const capabilities = this.snapshot.engines.get(engine);
    if (capabilities === undefined || capabilities.structuredOutput) {
      return;
    }
    const table = this.definition.autonomy;
    for (const line of table.overridden) {
      if (AGENT_CHOICES.has(table.lines[line])) {
        this.findings.error(['autonomy', line], 'workflow.error.profileNeedsStructuredOutput', {
          engine,
          line,
        });
      }
    }
  }

  /** The rules of a step that answers a question or a plan (plan 35, B-09). */
  private answer(step: WorkflowStep): void {
    const responder = step.fields['responder'];
    const engine =
      isRecord(responder) && typeof responder['engine'] === 'string'
        ? responder['engine']
        : this.engineOf(null);
    const flow = this.currentFlow;
    const earlier =
      flow === undefined
        ? undefined
        : [...flow.graph.before(step.name)].find((name) =>
            ANSWER_ACTIONS.has(flow.steps.get(name)?.action ?? ''),
          );
    checkAnswerStep(
      step,
      {
        trigger: this.definition.trigger.on,
        earlier: earlier ?? null,
        responderEngine: engine,
        responderCapabilities: this.snapshot.engines.get(engine) ?? null,
      },
      (path, key, params) => {
        this.findings.error(path, key, params);
      },
      (path, key, params) => {
        this.findings.warning(path, key, params);
      },
    );
  }

  /**
   * The steps of the chained work (plan 34): a `diagnose` on an engine with no structured output runs
   * and diagnoses nothing (S-81); a `verify` needs a command — its own, or the workflow's (S-62).
   */
  private chainedWork(step: WorkflowStep): void {
    if (step.action === 'diagnose') {
      const capabilities = this.snapshot.engines.get(this.engineOf(step));
      if (capabilities !== undefined && !capabilities.structuredOutput) {
        this.findings.warning([...step.path, 'action'], 'workflow.warning.diagnoseUnavailable', {
          engine: this.engineOf(step),
        });
      }
    }
    if (
      step.action === 'verify' &&
      typeof step.fields['command'] !== 'string' &&
      this.definition.verify === null
    ) {
      this.findings.error([...step.path, 'action'], 'workflow.error.verifyCommandMissing', {});
    }
    // The batches a YAML lists wait for what they say, or the one before; nothing else (S-156).
    const items = step.fields['items'];
    if (step.action === 'foreach' && Array.isArray(items)) {
      const graph = dependenciesOf(items);
      if ('messageKey' in graph) {
        this.findings.error([...step.path, 'items'], graph.messageKey, graph.params);
      }
    }
  }

  private sessionStart(step: WorkflowStep): void {
    const engineAt = step.fields['engine'] === undefined ? ['engine'] : [...step.path, 'engine'];
    const capabilities = this.capabilities(this.engineOf(step), engineAt);
    // A schema or a handoff (plan 34, S-14) — both are structured output the engine must declare.
    if (
      step.fields['output'] !== undefined &&
      capabilities !== null &&
      !capabilities.structuredOutput
    ) {
      this.findings.error([...step.path, 'output'], 'workflow.error.outputUnavailable', {
        engine: this.engineOf(step),
      });
    }
    this.folder(step.fields['workspace'], [...step.path, 'workspace']);
    this.allow(step);
  }

  private folder(value: unknown, at: IssuePath): void {
    if (typeof value === 'string' && this.snapshot.workspaces.get(value) === false) {
      this.findings.error(at, 'workflow.error.workspaceNotAllowed', { workspace: value });
    }
  }

  /** The list `allow` of `auto` (D-23, S-241): each item a known kind with its scope, inside the folder. */
  private allow(step: WorkflowStep): void {
    const allow = step.fields['allow'];
    const auto = step.fields['permissions'] === 'auto';
    if (allow !== undefined && !auto) {
      this.findings.error([...step.path, 'allow'], 'workflow.error.allowWithoutAuto');
      return;
    }
    if (auto && !Array.isArray(allow)) {
      this.findings.error([...step.path, 'permissions'], 'workflow.error.autoWithoutAllow');
      return;
    }
    (Array.isArray(allow) ? allow : []).forEach(
      (item: Readonly<Record<string, unknown>>, index) => {
        this.allowItem(item, [...step.path, 'allow', index], step.fields['workspace']);
      },
    );
  }

  private allowItem(
    item: Readonly<Record<string, unknown>>,
    at: IssuePath,
    workspace: unknown,
  ): void {
    const kind = String(item['kind']);
    if (!(KNOWN_TOOL_KINDS as readonly string[]).includes(kind)) {
      this.findings.error([...at, 'kind'], 'workflow.error.allowKindUnknown', { kind });
      return;
    }
    const isFile = FILE_KINDS.has(kind);
    if (!isFile && kind !== 'shell') {
      this.findings.error([...at, 'kind'], 'workflow.error.allowKindWithoutTarget', { kind });
      return;
    }
    const scope = isFile ? item['under'] : item['command'];
    const wrong = isFile ? item['command'] : item['under'];
    if (typeof scope !== 'string' || wrong !== undefined) {
      this.findings.error(at, 'workflow.error.allowScopeMissing', { kind });
      return;
    }
    if (isFile && !insideWorkspace(scope, workspace)) {
      this.findings.error([...at, 'under'], 'workflow.error.allowOutsideWorkspace', {
        under: scope,
      });
    }
  }

  private trigger(): void {
    const trigger = this.definition.trigger;
    const capability =
      trigger.on === 'session.questionAsked'
        ? 'questions'
        : trigger.on === 'session.planProposed'
          ? 'planApproval'
          : null;
    if (capability !== null) {
      const engine = this.engineOf(null);
      const capabilities = this.capabilities(engine, ['engine']);
      if (capabilities !== null && !capabilities[capability]) {
        this.findings.warning(['trigger', 'on'], 'workflow.warning.capabilityMissing', {
          engine,
          capability,
        });
      }
    }
    if (trigger.where !== null) {
      const comparisons = Object.fromEntries(
        Object.entries(trigger.where).filter(([key]) => !WHERE_SHORTCUTS.has(key)),
      );
      this.condition(comparisons, ['trigger', 'where'], null, false);
    }
    if (trigger.on === 'files.changed') {
      this.files();
    }
    if (trigger.on === 'schedule') {
      this.schedule();
    }
  }

  /**
   * The time of a `schedule` (plan 37, B-11): five cron fields and an IANA zone (D-13) — empty is the
   * server's, always one —, no more times in an hour than the runs the workflow may start in one
   * (D-15, the installation's ceiling included), and a `where` over `firedAt` alone (S-75).
   */
  private schedule(): void {
    const { fields, where } = this.definition.trigger;
    const reading = parseSchedule(fields['cron'], fields['timezone'], 'UTC');
    if (reading.kind === 'invalid') {
      this.findings.error(['trigger', reading.field], 'workflow.error.scheduleInvalid', {
        field: reading.field,
        reason: reading.reason,
      });
    } else {
      const perHour = maxFiresPerHour(reading.schedule.cron);
      const limit = Math.min(
        this.definition.limits.maxRunsPerHour,
        this.snapshot.ceilings.maxRunsPerHour,
      );
      if (perHour > limit) {
        this.findings.error(['trigger', 'cron'], 'workflow.error.scheduleTooFrequent', {
          perHour,
          limit,
        });
      }
    }
    for (const path of scheduleWhereProblems(where ?? {}, WHERE_SHORTCUTS)) {
      this.findings.error(['trigger', 'where', path], 'workflow.error.scheduleWhere', { path });
    }
  }

  /** The folder a `files.changed` watches (D-09): allowed, globs inside it, a sane debounce. */
  private files(): void {
    const fields = this.definition.trigger.fields;
    this.folder(fields['workspace'], ['trigger', 'workspace']);
    const debounce =
      typeof fields['debounce'] === 'string' ? parseDuration(fields['debounce']) : null;
    if (debounce !== null && (debounce < DEBOUNCE_MIN_MS || debounce > DEBOUNCE_MAX_MS)) {
      this.findings.error(['trigger', 'debounce'], 'workflow.error.outOfRange', {
        min: '1s',
        max: '60s',
      });
    }
    const paths = Array.isArray(fields['paths']) ? fields['paths'] : [];
    paths.forEach((glob: unknown, index) => {
      const text = String(glob);
      if (text.startsWith('/') || text.split('/').includes('..')) {
        this.findings.error(['trigger', 'paths', index], 'workflow.error.globInvalid', {
          glob: text,
        });
      }
    });
  }

  /** A cost ceiling on an engine that reports no cost could never be kept (S-35). */
  private cost(): void {
    const engines = new Set<string>([this.engineOf(null)]);
    const sessions = (steps: ReadonlyMap<string, WorkflowStep>): void => {
      for (const step of steps.values()) {
        if (step.action === 'session.start') {
          engines.add(this.engineOf(step));
        }
        if (step.children !== null) {
          sessions(step.children);
        }
      }
    };
    sessions(this.definition.steps);

    if (!this.definition.limitsGiven.includes('maxCostUsd')) {
      return;
    }
    for (const engine of engines) {
      if (this.snapshot.engines.get(engine)?.cost === 'none') {
        this.findings.error(['limits', 'maxCostUsd'], 'workflow.error.costUnavailable', { engine });
      }
    }
  }
}

/** [path] with `.` and `..` resolved, or `null` when `..` climbs past the root. */
export function normalizePath(path: string): string | null {
  const parts: string[] = [];
  for (const part of path.split('/')) {
    if (part === '..' && parts.pop() === undefined) {
      return null;
    }
    if (part !== '..' && part !== '' && part !== '.') {
      parts.push(part);
    }
  }
  return `/${parts.join('/')}`;
}

/** Whether [under], relative or absolute, stays inside [workspace] once `..` and `.` are resolved. */
export function insideWorkspace(under: string, workspace: unknown): boolean {
  const base = typeof workspace === 'string' && !workspace.includes('{{') ? workspace : null;
  if (base === null) {
    // A folder only known when the run starts: a relative path that never climbs is inside it.
    return !under.startsWith('/') && !under.split('/').includes('..');
  }
  const resolved = normalizePath(under.startsWith('/') ? under : `${base}/${under}`);
  const root = base.replace(/\/+$/, '');
  return resolved !== null && (resolved === root || resolved.startsWith(`${root}/`));
}

/** The validation of a definition against this installation (B-09): errors and warnings. */
export function validateSemantics(
  definition: WorkflowDefinition,
  snapshot: InstallationSnapshot,
): WorkflowFindings {
  return new Validator(definition, snapshot).run();
}

/** Every step of [step]'s sub-flow, at any depth — none for a step without one. */
function subFlowNames(step: WorkflowStep): string[] {
  return [...(step.children?.values() ?? [])].flatMap((child) => [
    child.name,
    ...subFlowNames(child),
  ]);
}
