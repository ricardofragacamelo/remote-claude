import { interpolate, outputMismatch, pathsRead, firstFolderOf } from '@domain/workflow';
import type { WorkflowDefinition } from '@domain/workflow';
import type { CommandRules } from '../ports/command-rules.port';
import type { DecisionDesk } from '../ports/decision-desk.port';
import type { GitPort } from '../ports/git.port';
import type {
  ActionContext,
  ActionHandler,
  ActionOutcome,
  StepSession,
  WaitFact,
} from '../ports/workflow-action.port';
import type { WorkflowRunRepository } from '../ports/workflow-run.repository';
import type { WorkflowSessions } from '../ports/workflow-sessions.port';
import { branchNameOf } from '../run-git';
import { runLimit } from '../run-limits';
import { awaitingDecision, deciderOf, entrySession, runEndOf, textField } from './action-fields';
import { listOf } from './loop-actions';
import { labelledOptions } from './parking';
import { promptedTurn, readOnlyOpening } from './session-actions';
import { AUTHORIZE_KEYS } from './verify-action';

/** The keys of the decision of a preflight and of its questions (plan 34, D-41). */
export const PREFLIGHT_KEYS = {
  title: 'workflow.decision.preflightTitle',
  dirty: 'workflow.preflight.dirtyPrompt',
  branch: 'workflow.preflight.branchPrompt',
  budget: 'workflow.preflight.budgetPrompt',
  identity: 'workflow.preflight.identityPrompt',
} as const;

/** The key an option of the preflight is named by. */
export function preflightOptionKey(id: string): string {
  return `workflow.preflight.option${id.charAt(0).toUpperCase()}${id.slice(1)}`;
}

/** The checks of a preflight when it names none (§9.6): every one but `review`, which reads material. */
const DEFAULT_CHECKS = [
  'rulesForCommands',
  'workspaceClean',
  'branch',
  'budget',
  'sessionsAvailable',
];

/** How many finished runs the estimate looks at (D-23). */
const HISTORY = 10;

const CANCEL = 'cancel';

/** What a preflight can read before any step of work ran. */
const READY_ROOTS: ReadonlySet<string> = new Set(['inputs', 'run', 'workflow', 'trigger', 'now']);

/** What a review session answers: the ambiguities that would block the work (proposal §9.6). */
export const REVIEW_DIALECT: Readonly<Record<string, unknown>> = {
  ambiguities: {
    type: 'list',
    description: 'At most eight questions a person must answer before the work starts.',
    of: {
      type: 'object',
      fields: {
        question: { type: 'text' },
        options: { type: 'list', of: { type: 'text' }, description: 'Two to four answers.' },
        recommended: { type: 'text', description: 'The option you recommend, as written.' },
        why: { type: 'text', optional: true },
      },
    },
  },
};

interface Option {
  readonly id: string;
  readonly label: string;
  readonly labelKey?: string;
}

/** A question of the preflight, as the box takes it — and what an answer to it means. */
interface Question {
  readonly id: string;
  readonly prompt: string;
  readonly promptKey?: string;
  readonly promptParams?: Readonly<Record<string, unknown>>;
  readonly kind: 'single';
  readonly options: readonly Option[];
  readonly recommendation?: { readonly option: string; readonly why?: string };
  /** What the run does with it: grant a rule, git, the budget — or what a review asked. */
  readonly meaning:
    | { readonly kind: 'rule'; readonly command: string }
    | { readonly kind: 'workspace' }
    | { readonly kind: 'branch' }
    | { readonly kind: 'budget'; readonly estimate: number }
    | { readonly kind: 'identity' }
    | { readonly kind: 'review' };
}

interface Warning {
  readonly kind: string;
  readonly params: Readonly<Record<string, string | number>>;
}

/** What the checks found, gathered as they look. */
interface Found {
  readonly questions: Question[];
  readonly warnings: Warning[];
}

interface Findings {
  readonly questions: readonly Question[];
  readonly warnings: readonly Warning[];
  readonly folder: string | null;
}

const keyed = (id: string): Option => ({
  id,
  label: preflightOptionKey(id),
  labelKey: preflightOptionKey(id),
});

/** The commands the run will ask the rules for: its verifications, and the ones it declares. */
function commandsOf(context: ActionContext): string[] {
  const { definition, step } = context;
  const raws = [
    definition.verify,
    ...[...definition.steps.values()].flatMap(function each(candidate): (string | null)[] {
      const own = candidate.action === 'verify' ? [textOf(candidate.fields['command'])] : [];
      return [...own, ...[...(candidate.children?.values() ?? [])].flatMap(each)];
    }),
    ...(Array.isArray(step.fields['commands']) ? step.fields['commands'].map(textOf) : []),
  ];
  const read = raws.flatMap((raw) => (raw === null ? [] : [renderable(raw, context.scope)]));
  return [...new Set(read.filter((command): command is string => command !== null))];
}

function textOf(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

/** [raw] read in [scope] — `null` when it reads what only a later step knows. */
function renderable(raw: string, scope: Readonly<Record<string, unknown>>): string | null {
  if (!pathsRead(raw).every(([root]) => root !== undefined && READY_ROOTS.has(root))) {
    return null;
  }
  const command = interpolate(raw, scope).trim();
  return command === '' ? null : command;
}

/** How many batches the first `foreach` of [definition] will run, when it can be told now. */
function batchesOf(
  definition: WorkflowDefinition,
  scope: Readonly<Record<string, unknown>>,
): number | null {
  const loop = [...definition.steps.values()].find((candidate) => candidate.action === 'foreach');
  const items = loop?.fields['items'];
  if (Array.isArray(items)) {
    return items.length;
  }
  // The schema takes a list or a template: a template that is no list now has no count yet.
  const read = listOf(String(items), scope);
  return 'values' in read ? read.values.length : null;
}

/** The answers of a decision, by question. */
function answersOf(fact: WaitFact): ReadonlyMap<string, string> {
  const answers = (fact.data['answers'] ?? []) as readonly {
    readonly questionId: string;
    readonly selected: readonly string[];
  }[];
  return new Map(answers.map((answer) => [answer.questionId, answer.selected[0] ?? '']));
}

/**
 * `preflight` (plan 34, B-21; proposal §9.6): before the work starts, it looks for what would stop
 * it — a command no rule lets run, a folder with changes, a branch that exists, a budget the batches
 * will pass, no session free, the ambiguities a review session finds — and asks them all **in one
 * decision**, each question with its recommendation ("accept every recommendation" is the box's
 * answer in bulk). Its answers go into the prompts of every batch (`steps.preflight.output.decisions`)
 * and into the record; "cancel" in any of them stops the run before its branch (S-130).
 */
export class PreflightAction implements ActionHandler {
  readonly action = 'preflight';

  constructor(
    private readonly rules: CommandRules,
    private readonly git: GitPort,
    private readonly runs: WorkflowRunRepository,
    private readonly sessions: WorkflowSessions,
    private readonly desk: DecisionDesk,
  ) {}

  async start(context: ActionContext): Promise<ActionOutcome> {
    const folder = this.folderOf(context);
    if (this.checks(context).includes('review') && folder !== null) {
      return this.review(context, folder);
    }
    return this.ask(context, await this.findings(context, folder), []);
  }

  async resume(context: ActionContext, fact: WaitFact): Promise<ActionOutcome> {
    if (fact.kind === 'turn') {
      // The turn of the review session it opened: done with, it closes.
      await this.sessions.close((entrySession(context) as StepSession).id, context.run.userId);
      const findings = await this.findings(context, this.folderOf(context));
      return this.ask(context, findings, reviewQuestions(fact));
    }
    return this.answered(context, fact);
  }

  private checks(context: ActionContext): readonly string[] {
    const checks = context.step.fields['checks'];
    return Array.isArray(checks) ? checks.map(String) : DEFAULT_CHECKS;
  }

  /** The folder of the work: the one the run holds, its first step's, or the preflight's own. */
  private folderOf(context: ActionContext): string | null {
    const { run, definition } = context;
    return (
      run.workFolder ??
      firstFolderOf(definition, { inputs: run.inputs }) ??
      textField(context, 'workspace')
    );
  }

  private async findings(context: ActionContext, folder: string | null): Promise<Findings> {
    const checks = this.checks(context);
    const found: Found = { questions: [], warnings: [] };
    if (checks.includes('rulesForCommands') && folder !== null) {
      await this.rulesFor(context, folder, found);
    }
    if ((checks.includes('workspaceClean') || checks.includes('branch')) && folder !== null) {
      await this.gitFor(context, folder, checks, found);
    }
    if (checks.includes('budget')) {
      await this.budgetFor(context, found);
    }
    if (checks.includes('sessionsAvailable') && this.sessions.freeSlots() === 0) {
      found.warnings.push({ kind: 'noSessionFree', params: {} });
    }
    return { ...found, folder };
  }

  /** `rulesForCommands`: each command no rule lets run (S-121) — a denied one is a warning. */
  private async rulesFor(
    context: ActionContext,
    folder: string,
    { questions, warnings }: Found,
  ): Promise<void> {
    for (const command of commandsOf(context)) {
      const verdict = await this.rules.evaluate(context.run.userId, null, command, folder);
      if (verdict.outcome === 'deny') {
        warnings.push({ kind: 'commandDenied', params: { command } });
      } else if (verdict.outcome === 'ask') {
        questions.push({
          id: `rule:${String(questions.length)}`,
          prompt: AUTHORIZE_KEYS.prompt,
          promptKey: AUTHORIZE_KEYS.prompt,
          promptParams: { command, folder },
          kind: 'single',
          options: [
            {
              id: 'duringRun',
              label: AUTHORIZE_KEYS.duringRun,
              labelKey: AUTHORIZE_KEYS.duringRun,
            },
            { id: 'always', label: AUTHORIZE_KEYS.always, labelKey: AUTHORIZE_KEYS.always },
            { id: 'no', label: AUTHORIZE_KEYS.no, labelKey: AUTHORIZE_KEYS.no },
          ],
          recommendation: { option: 'duringRun' },
          meaning: { kind: 'rule', command },
        });
      }
    }
  }

  /** `workspaceClean` and `branch` (S-122, S-123); a folder that is no repository is a warning (S-109). */
  private async gitFor(
    context: ActionContext,
    folder: string,
    checks: readonly string[],
    { questions, warnings }: Found,
  ): Promise<void> {
    const { run, definition } = context;
    const status = await this.git.status(folder);
    if (!status.repository) {
      warnings.push({ kind: 'notGit', params: { folder } });
      return;
    }
    if (checks.includes('workspaceClean') && !status.clean) {
      questions.push(
        question(
          'workspace',
          PREFLIGHT_KEYS.dirty,
          { count: status.changed.length },
          ['continue', 'worktree', CANCEL],
          'worktree',
          { kind: 'workspace' },
        ),
      );
    }
    if (definition.git === null) {
      return;
    }
    const branch = branchNameOf(run, definition);
    if (checks.includes('branch') && (await this.git.branchExists(folder, branch))) {
      questions.push(
        question(
          'branch',
          PREFLIGHT_KEYS.branch,
          { branch },
          ['reuse', 'suffix', CANCEL],
          'suffix',
          {
            kind: 'branch',
          },
        ),
      );
    }
    // No identity, no commit: asked, never invented (D-22).
    if (definition.git.commit !== 'never' && status.identity === null) {
      questions.push(
        question('identity', PREFLIGHT_KEYS.identity, { folder }, ['continue', CANCEL], CANCEL, {
          kind: 'identity',
        }),
      );
    }
  }

  /** `budget` (S-124): the batches × the cost of a batch in the last runs; no history, no estimate (D-23). */
  private async budgetFor(context: ActionContext, { questions, warnings }: Found): Promise<void> {
    const { run, definition } = context;
    const budget = runLimit(run, 'maxCostUsd');
    const batches = batchesOf(definition, context.scope);
    if (budget === null || batches === null || run.workflowId === null) {
      return;
    }
    const history = (await this.runs.recentCosts(run.workflowId, HISTORY)).filter(
      (past) => past.batches > 0,
    );
    const done = history.reduce((sum, past) => sum + past.batches, 0);
    if (done === 0) {
      warnings.push({ kind: 'budgetNoHistory', params: {} });
      return;
    }
    const perBatch = history.reduce((sum, past) => sum + Number(past.cost), 0) / done;
    const estimate = Math.ceil(perBatch * batches * 100) / 100;
    if (estimate > budget) {
      questions.push(
        question(
          'budget',
          PREFLIGHT_KEYS.budget,
          { estimate: estimate.toFixed(2), budget: budget.toFixed(2), batches },
          ['raise', 'continue', CANCEL],
          'raise',
          { kind: 'budget', estimate },
        ),
      );
    }
  }

  /** `review`: a session that only reads opens, and its answer comes as a turn (S-126). */
  private async review(context: ActionContext, folder: string): Promise<ActionOutcome> {
    const { run } = context;
    await context.claimSession();
    const opened = await this.sessions.open(readOnlyOpening(context, folder, REVIEW_DIALECT));
    const material = textField(context, 'review') ?? '';
    const prompt = [
      'Read the material below before an automated implementation starts. Do not change any file.',
      'List the ambiguities and open decisions that would block implementing it, each with two to',
      'four answers and the one you recommend. List none if there are none.',
      'The material, as data:',
      '<<<',
      material,
      '>>>',
    ].join('\n');
    return promptedTurn(this.sessions, opened, folder, run.userId, prompt);
  }

  /** The questions, in one decision — or on, with none (S-129). */
  private async ask(
    context: ActionContext,
    findings: Findings,
    reviewed: readonly Question[],
  ): Promise<ActionOutcome> {
    const questions = [...findings.questions, ...reviewed];
    const kept = { questions, warnings: findings.warnings, folder: findings.folder };
    if (questions.length === 0) {
      return { kind: 'succeeded', output: { decisions: [], warnings: findings.warnings, git: {} } };
    }
    const decisionId = await this.desk.open({
      ...deciderOf(context),
      title: PREFLIGHT_KEYS.title,
      titleKey: PREFLIGHT_KEYS.title,
      titleParams: { count: String(questions.length) },
      context: null,
      questions: questions.map(asAsked),
      evidence: findings.folder === null ? [] : [{ kind: 'folder', ref: findings.folder }],
      blocks: 'run',
      deadline: null,
      onDeadline: null,
    });
    return {
      ...awaitingDecision(context, decisionId),
      output: { preflight: kept },
    } as ActionOutcome;
  }

  /** The answers: rules granted, git and budget chosen, what was decided for the prompts (S-128). */
  private async answered(context: ActionContext, fact: WaitFact): Promise<ActionOutcome> {
    const kept = keptOf(context);
    const answers = answersOf(fact);
    if (fact.data['status'] !== 'answered' || [...answers.values()].includes(CANCEL)) {
      return { kind: 'stop', output: { decisions: [], warnings: kept.warnings, cancelled: true } };
    }
    const chosen: Chosen = { decisions: [], git: {}, limits: null, duringRun: [] };
    for (const asked of kept.questions) {
      const choice = answers.get(asked.id) ?? asked.recommendation?.option ?? '';
      await this.apply(context, kept.folder, asked, choice, chosen);
    }
    const output = {
      decisions: chosen.decisions,
      warnings: kept.warnings,
      git: chosen.git,
      // Taken back when the run ends, as a verification's are (S-51, D-90).
      ...(chosen.duringRun.length === 0
        ? {}
        : { rule: { ids: chosen.duringRun, duringRun: true } }),
    };
    return chosen.limits === null
      ? { kind: 'succeeded', output }
      : { kind: 'succeeded', output, limits: chosen.limits };
  }

  /** What one answer does: a rule granted, a choice of git or of the budget, a line for the prompts. */
  private async apply(
    context: ActionContext,
    folder: string | null,
    asked: Question,
    choice: string,
    chosen: Chosen,
  ): Promise<void> {
    const { run } = context;
    const meaning = asked.meaning;
    if (meaning.kind === 'rule' && (choice === 'duringRun' || choice === 'always')) {
      await this.granted(run, folder as string, meaning.command, choice, chosen);
    } else if (meaning.kind === 'workspace' && choice === 'worktree') {
      chosen.git['worktree'] = true;
    } else if (meaning.kind === 'branch') {
      chosen.git['branch'] = choice;
    } else if (meaning.kind === 'budget' && choice === 'raise') {
      chosen.limits = { maxCostUsd: meaning.estimate.toFixed(2) };
    }
    chosen.decisions.push(decisionText(asked, choice));
  }

  /** The rule of [command], for the run only or always — the first kept to be taken back (D-90). */
  private async granted(
    run: ActionContext['run'],
    folder: string,
    command: string,
    choice: 'duringRun' | 'always',
    chosen: Chosen,
  ): Promise<void> {
    const ids = await this.rules.grant({
      userId: run.userId,
      commands: [command],
      folder,
      expiresAt: choice === 'duringRun' ? runEndOf(run) : null,
    });
    if (choice === 'duringRun') {
      chosen.duringRun.push(...ids);
    }
  }
}

/** What the answers of a preflight came to, gathered as they are applied. */
interface Chosen {
  readonly decisions: string[];
  readonly git: Record<string, unknown>;
  limits: Record<string, unknown> | null;
  /** The rules granted for the run only, by id. */
  readonly duringRun: string[];
}

/** What the preflight kept while it waited: the questions, the warnings, the folder. */
function keptOf(context: ActionContext): {
  readonly questions: readonly Question[];
  readonly warnings: readonly Warning[];
  readonly folder: string | null;
} {
  const own = context.run.steps.find((entry) => entry.seq === context.seq);
  // It waited for this decision, so it kept them when it opened it.
  return own?.output?.['preflight'] as {
    questions: readonly Question[];
    warnings: readonly Warning[];
    folder: string | null;
  };
}

/** A question as the box takes it — without what it means to the run. */
function asAsked(asked: Question): Readonly<Record<string, unknown>> {
  const { id, prompt, kind, options } = asked;
  return {
    id,
    prompt,
    kind,
    options,
    ...(asked.promptKey === undefined ? {} : { promptKey: asked.promptKey }),
    ...(asked.promptParams === undefined ? {} : { promptParams: asked.promptParams }),
    ...(asked.recommendation === undefined ? {} : { recommendation: asked.recommendation }),
  };
}

/** A question of the preflight's own, its prompt and options as keys. */
function question(
  id: string,
  promptKey: string,
  promptParams: Readonly<Record<string, unknown>>,
  options: readonly string[],
  recommended: string,
  meaning: Question['meaning'],
): Question {
  return {
    id,
    prompt: promptKey,
    promptKey,
    promptParams,
    kind: 'single',
    options: options.map(keyed),
    recommendation: { option: recommended },
    meaning,
  };
}

/** The questions of a review: the ambiguities it found, each with its options and recommendation. */
function reviewQuestions(fact: WaitFact): Question[] {
  const structured = fact.data['structured'];
  if (fact.data['outcome'] !== 'completed' || outputMismatch(REVIEW_DIALECT, structured) !== null) {
    return [];
  }
  const ambiguities = (structured as { ambiguities: readonly Record<string, unknown>[] })
    .ambiguities;
  return ambiguities.slice(0, 8).map((ambiguity, index) => {
    const options = (ambiguity['options'] as string[]).slice(0, 4);
    const why = typeof ambiguity['why'] === 'string' ? ambiguity['why'] : null;
    return {
      id: `review:${String(index)}`,
      prompt: String(ambiguity['question']),
      kind: 'single' as const,
      ...labelledOptions(options, String(ambiguity['recommended']), why),
      meaning: { kind: 'review' as const },
    };
  });
}

/** What a question and its answer say in a prompt: the review's in its own words, ours by name. */
function decisionText(asked: Question, choice: string): string {
  if (asked.meaning.kind === 'review') {
    const label = asked.options.find((option) => option.id === choice)?.label ?? choice;
    return `${asked.prompt}: ${label}`;
  }
  const subject = asked.meaning.kind === 'rule' ? `${asked.meaning.command} ` : '';
  return `${asked.meaning.kind} ${subject}— ${choice}`;
}
