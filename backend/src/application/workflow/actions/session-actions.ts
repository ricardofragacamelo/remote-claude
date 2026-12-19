import {
  HANDOFF_DIALECT,
  decides,
  handoffOf,
  isHandoff,
  jsonSchemaOf,
  outputMismatch,
  stepOf,
} from '@domain/workflow';
import { sessionAgent } from '@domain/workflow';
import type { WorkflowDefinition, WrittenAgent } from '@domain/workflow';
import type {
  ActionContext,
  ActionHandler,
  ActionOutcome,
  PendingInteraction,
  StepSession,
  WaitFact,
} from '../ports/workflow-action.port';
import type { DecisionDesk } from '../ports/decision-desk.port';
import type { Consulting, NoteConsultant } from '../ports/note-consultant.port';
import {
  WorkflowSessionGoneError,
  WorkflowSessionNoCapacityError,
} from '../ports/workflow-sessions.port';
import type {
  OpenedWorkflowSession,
  PermissionProfile,
  WorkflowAllowItem,
  WorkflowSessionOpening,
  WorkflowSessions,
} from '../ports/workflow-sessions.port';
import type { StoredRun } from '../ports/workflow-run.repository';
import { itemAt } from '../run-items';
import { answerPrompt, noteQuestions, PARKED_KEYS, parkedOf, parkedQuestions } from './parking';
import type { Parked } from './parking';
import {
  awaitingDecision,
  deciderOf,
  entrySession,
  promptText,
  rawText,
  requiredText,
  runSession,
  textField,
  workFolderIn,
} from './action-fields';

/** What a step that drives a session waits for after its prompt (§6.5). */
type WaitFor = 'turn' | 'close' | 'none';

function waitForOf(context: ActionContext): WaitFor {
  const value = context.step.fields['waitFor'];
  return value === 'close' || value === 'none' ? value : 'turn';
}

/** The longest raw output an `invalidOutput` keeps, to be shown as it came (S-11). */
const RAW_OUTPUT_MAX = 20_000;

/** The dialect of the step's `output.schema` — the fixed one of a handoff (plan 34, B-04) — or `null`. */
function dialectOf(
  fields: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> | null {
  const output = fields['output'];
  if (output === 'handoff') {
    return HANDOFF_DIALECT;
  }
  if (typeof output !== 'object' || output === null) {
    return null;
  }
  const schema = (output as Readonly<Record<string, unknown>>)['schema'];
  return typeof schema === 'object' && schema !== null
    ? (schema as Readonly<Record<string, unknown>>)
    : null;
}

/** The schema of the step of [run] that opened [sessionId] — what a `session.prompt` answers against (D-25). */
function sessionDialect(
  run: StoredRun,
  definition: WorkflowDefinition,
  sessionId: string,
): Readonly<Record<string, unknown>> | null {
  const opener = run.steps.find(
    (entry) => entry.session?.id === sessionId && entry.action === 'session.start',
  );
  const step = opener === undefined ? undefined : stepOf(definition, opener.step);
  return step === undefined ? null : dialectOf(step.fields);
}

function failed(
  kind: 'sessionFailed' | 'invalidOutput' | 'permissionDenied',
  params: Record<string, string>,
  details: string | null = null,
): ActionOutcome {
  return { kind: 'failed', error: { kind, params, details } };
}

/** What the agent answered, as text — kept on an `invalidOutput` for the screen to show (S-11). */
function rawOutput(data: Readonly<Record<string, unknown>>): string | null {
  const raw = data['structured'] ?? data['lastMessage'] ?? null;
  if (raw === null) {
    return null;
  }
  const text = typeof raw === 'string' ? raw : JSON.stringify(raw);
  return text.slice(0, RAW_OUTPUT_MAX);
}

/**
 * The output of a step whose turn held its schema: a handoff checked for what a person could not
 * answer (S-10) and cut to its ceilings (S-15) — or the structured output as it came.
 */
function structuredOutcome(
  data: Readonly<Record<string, unknown>>,
  dialect: Readonly<Record<string, unknown>> | null,
): { readonly structured: unknown; readonly handoff?: unknown } | ActionOutcome {
  const structured = data['structured'] ?? null;
  if (dialect !== HANDOFF_DIALECT) {
    return { structured };
  }
  const note = handoffOf(structured as Readonly<Record<string, unknown>>);
  if (!isHandoff(note)) {
    return failed('invalidOutput', { field: note.field, expected: note.expected }, rawOutput(data));
  }
  return { structured: note, handoff: note };
}

/**
 * What a turn came to (S-125, S-126, S-128): the output of the step — the text the agent ended with,
 * the structured output checked again on this side against [dialect], the cost — or its failure.
 */
function turnOutcome(
  fact: WaitFact,
  session: StepSession,
  dialect: Readonly<Record<string, unknown>> | null,
): ActionOutcome {
  const data = fact.data;
  const refused = turnRefusal(data, dialect);
  if (refused !== null) {
    return refused;
  }
  const checked = structuredOutcome(data, dialect);
  if ('kind' in checked) {
    return checked;
  }
  const denied = deniedRefusal(data, checked.handoff);
  if (denied !== null) {
    return denied;
  }
  return {
    kind: 'succeeded',
    session,
    output: {
      sessionId: session.id,
      conversation: session.conversation,
      text: data['lastMessage'] ?? null,
      costUsd: data['costUsd'] ?? null,
      ...checked,
    },
  };
}

/** What makes a turn no answer at all: an output the engine refused, a turn that did not end well, the wrong shape. */
function turnRefusal(
  data: Readonly<Record<string, unknown>>,
  dialect: Readonly<Record<string, unknown>> | null,
): ActionOutcome | null {
  if (dialect !== null && data['outputInvalid'] === true) {
    return failed('invalidOutput', { field: '$', expected: 'object' }, rawOutput(data));
  }
  if (data['outcome'] !== 'completed') {
    return failed('sessionFailed', { cause: String(data['outcome'] ?? 'unknown') });
  }
  const mismatch = dialect === null ? null : outputMismatch(dialect, data['structured']);
  return mismatch === null
    ? null
    : failed(
        'invalidOutput',
        { field: mismatch.field, expected: mismatch.expected },
        rawOutput(data),
      );
}

/** A tool refused, and a batch the session could not finish: the refusal is the failure (S-74). */
function deniedRefusal(
  data: Readonly<Record<string, unknown>>,
  handoff: unknown,
): ActionOutcome | null {
  const denied = Array.isArray(data['denied']) ? (data['denied'] as string[]) : [];
  const note = handoff as { status?: string } | undefined;
  if (denied.length === 0 || note === undefined || note.status === 'done') {
    return null;
  }
  return failed('permissionDenied', { kind: String(denied[0]), status: String(note.status) });
}

/** The output of a step that does not wait: the session, and nothing it said yet. */
function noWaitOutput(session: StepSession): ActionOutcome {
  return {
    kind: 'succeeded',
    session,
    output: {
      sessionId: session.id,
      conversation: session.conversation,
      text: null,
      structured: null,
      costUsd: null,
    },
  };
}

/** After the prompt went: wait for the turn, for the close, or go on now (S-130). */
function afterPrompt(session: StepSession, waitFor: WaitFor, prompt: string): ActionOutcome {
  if (waitFor === 'none') {
    return noWaitOutput(session);
  }
  return { kind: 'waiting', wait: { kind: waitFor, reference: session.id }, session, prompt };
}

function allowOf(fields: Readonly<Record<string, unknown>>): readonly WorkflowAllowItem[] {
  const allow = fields['allow'];
  if (!Array.isArray(allow)) {
    return [];
  }
  return allow.map((item: Readonly<Record<string, unknown>>) => ({
    kind: String(item['kind']),
    under: typeof item['under'] === 'string' ? item['under'] : null,
    command: typeof item['command'] === 'string' ? item['command'] : null,
  }));
}

/**
 * `session.start` (plan 32, B-26): opens a session with the run's origin and the step's policy,
 * sends the prompt filled from the run, and waits for what `waitFor` says. Without a free slot the
 * step waits for one (`capacity`, S-132), and tries again when one opens — without counting the
 * session twice. `closeAfter` (on unless written `false`) closes it once the output is in (S-129).
 */
export class SessionStartAction implements ActionHandler {
  readonly action = 'session.start';

  constructor(
    private readonly sessions: WorkflowSessions,
    // Plan 34, B-24: where a parked session asks again what it was waiting for.
    private readonly desk: DecisionDesk | null = null,
    // Plan 35, B-19: who reads a note's open decisions first, in `autonomous`.
    private readonly consultant: NoteConsultant | null = null,
  ) {}

  async start(context: ActionContext): Promise<ActionOutcome> {
    await context.claimSession();
    return this.openAndPrompt(context);
  }

  /**
   * The note's open decisions go to the architect first when the profile says so (plan 35, B-19) —
   * `null` when it does not, and the batch parks on them as always.
   */
  private async consulted(
    context: ActionContext,
    outcome: ActionOutcome,
    asked: PendingInteraction,
  ): Promise<ActionOutcome | null> {
    if (
      this.consultant === null ||
      decides(context.definition.autonomy, 'needsDecision') !== 'responder'
    ) {
      return null;
    }
    const output = 'output' in outcome ? (outcome.output ?? null) : null;
    const session = ('session' in outcome ? outcome.session : null) ?? entrySession(context);
    return this.consultant.consult(context, { output, session }, asked);
  }

  /**
   * Its `holdFor` ran out with a person still to answer (plan 34, B-24, S-145): the session is
   * interrupted and closed — its conversation kept, its slot given back —, and what it asked becomes
   * a decision of the run, which the step waits for.
   */
  async park(context: ActionContext, interaction: PendingInteraction): Promise<ActionOutcome> {
    const session = entrySession(context) as StepSession;
    const { run } = context;
    // A note's questions come with the turn over: nothing to interrupt.
    if (interaction.fromNote !== true) {
      await this.sessions.interrupt(session.id, run.userId);
    }
    await this.sessions.close(session.id, run.userId);
    const item = itemAt(run, context.definition, context.step.name);
    const decisionId = await (this.desk as DecisionDesk).open({
      ...deciderOf(context),
      title: PARKED_KEYS.title,
      titleKey: PARKED_KEYS.title,
      titleParams: { step: context.step.name, kind: interaction.kind },
      context: interaction.plan ?? null,
      questions: parkedQuestions(interaction),
      evidence: [{ kind: 'session', ref: session.id }],
      blocks: item === null || interaction.blocksRun === true ? 'run' : 'item',
      deadline: null,
      onDeadline: null,
    });
    const parked: Parked = { interaction, session, since: new Date().toISOString() };
    return {
      ...awaitingDecision(context, decisionId),
      session,
      output: { parked: { ...parked } },
    } as ActionOutcome;
  }

  async resume(context: ActionContext, fact: WaitFact): Promise<ActionOutcome> {
    if (fact.kind === 'capacity') {
      return this.openAndPrompt(context);
    }
    const parked = fact.kind === 'decision' ? parkedOf(context) : null;
    if (parked !== null) {
      return this.unpark(context, parked, fact);
    }
    const consulting = consultingOf(context);
    if (consulting !== null && this.consultant !== null) {
      // The architect's turn ended (plan 35, B-19): the batch goes on, or parks with both advices.
      return this.consultant.concluded(context, consulting, fact, (asked) =>
        this.park(withSession(context, consulting.session), asked),
      );
    }
    const session = entrySession(context);
    if (session === null) {
      return failed('sessionFailed', { cause: 'noSession' });
    }
    return fact.kind === 'close' ? noWaitOutput(session) : this.turnEnded(context, fact, session);
  }

  /** The batch's turn ended: its output — parked on what its note asks, or done. */
  private async turnEnded(
    context: ActionContext,
    fact: WaitFact,
    session: StepSession,
  ): Promise<ActionOutcome> {
    const outcome = turnOutcome(fact, session, dialectOf(context.step.fields));
    // The note asks a person what only a person can answer: the batch parks on it (S-157).
    const asked = outcome.kind === 'succeeded' ? noteQuestions(outcome.output, context) : null;
    if (asked !== null) {
      return (await this.consulted(context, outcome, asked)) ?? this.park(context, asked);
    }
    if (outcome.kind === 'succeeded' && context.step.fields['closeAfter'] !== false) {
      await this.sessions.close(session.id, context.run.userId);
    }
    return outcome;
  }

  /**
   * The answer to what a parked session asked (S-147…S-149): its conversation reopened with the
   * answer as a prompt (D-01) — and, for a call approved, a rule of the reopened session that lets
   * the same call run; on an engine that cannot reopen one, a new session of the step with the answer
   * in its prompt (D-24, S-151). A conversation gone fails the step, for a person to run the batch
   * again or stop (S-159).
   */
  private async unpark(
    context: ActionContext,
    parked: Parked,
    fact: WaitFact,
  ): Promise<ActionOutcome> {
    if (fact.data['status'] !== 'answered') {
      return failed('sessionFailed', { cause: 'parkedUnanswered' });
    }
    const said = answerPrompt(parked.interaction, fact);
    const engine = rawText(context.step, 'engine') ?? context.definition.engine;
    if (!this.sessions.canResume(engine)) {
      const prompt = `${promptText(context)}\n\nWhile you waited, a person answered:\n${said.text}`;
      return this.openAndPrompt(context, { resume: null, prompt });
    }
    try {
      return await this.openAndPrompt(context, {
        resume: parked.session.conversation,
        prompt: said.text,
        ...(said.approved && parked.interaction.permission !== undefined
          ? {
              allow: {
                pattern: parked.interaction.permission.pattern,
                by: String(fact.data['by'] ?? context.run.userId),
                requestId: parked.interaction.requestId,
              },
            }
          : {}),
      });
    } catch (error) {
      if (error instanceof WorkflowSessionGoneError) {
        return failed('sessionFailed', { cause: 'conversationGone' });
      }
      throw error;
    }
  }

  private async openAndPrompt(
    context: ActionContext,
    again: Reopening | null = null,
  ): Promise<ActionOutcome> {
    const { run } = context;
    const workspace = workFolderIn(run, requiredText(context, 'workspace'));
    const prompt = again?.prompt ?? promptText(context);
    let opened;
    try {
      opened = await this.sessions.open(stepOpening(context, workspace, again));
    } catch (error) {
      if (error instanceof WorkflowSessionNoCapacityError) {
        return { kind: 'waiting', wait: { kind: 'capacity', reference: null } };
      }
      throw error;
    }
    const session: StepSession = {
      id: opened.sessionId,
      conversation: opened.conversation,
      title: textField(context, 'title'),
      workspace,
      agent: opened.agent ?? null,
    };
    if (again?.allow !== undefined) {
      this.sessions.allowAgain(
        session.id,
        again.allow.by,
        again.allow.pattern,
        again.allow.requestId,
      );
    }
    await this.sessions.prompt(session.id, run.userId, prompt);
    return afterPrompt(session, waitForOf(context), prompt);
  }
}

/** The session [context]'s step opens, in [workspace] — reopening a conversation when [again] says. */
function stepOpening(
  context: ActionContext,
  workspace: string,
  again: Reopening | null,
): WorkflowSessionOpening {
  const { step, definition } = context;
  const agent = sessionAgent(definition, {
    engine: rawText(step, 'engine'),
    model: rawText(step, 'model'),
    effort: rawText(step, 'effort'),
  });
  const engine = agent.engine;
  const resumeId = textField(context, 'resume');
  const dialect = dialectOf(step.fields);
  const named = resumeId === null ? null : { engine, id: resumeId };
  return {
    ...openerOf(context),
    workspace,
    ...agent,
    permissions: step.fields['permissions'] as PermissionProfile,
    allow: allowOf(step.fields),
    outputSchema: dialect === null ? null : jsonSchemaOf(dialect),
    resume: again === null ? (context.resume?.conversation ?? named) : again.resume,
  };
}

/** How a parked step opens its session again: the conversation, the prompt, the rule (B-24). */
interface Reopening {
  readonly resume: { readonly engine: string | null; readonly id: string } | null;
  readonly prompt: string;
  readonly allow?: { readonly pattern: string; readonly by: string; readonly requestId: string };
}

/** The agent a read-only session runs as, when its step names one — the workflow's, else. */
export type ReadOnlyAgent = WrittenAgent;

/** A short session that only reads and answers in [dialect] — a diagnosis, a review (plan 34). */
export function readOnlyOpening(
  context: ActionContext,
  workspace: string,
  dialect: Readonly<Record<string, unknown>>,
  agent: ReadOnlyAgent = {},
): WorkflowSessionOpening {
  return {
    ...openerOf(context),
    workspace,
    ...sessionAgent(context.definition, agent),
    permissions: 'read-only',
    allow: [],
    outputSchema: jsonSchemaOf(dialect),
    resume: null,
  };
}

/** [prompt] sent to the session [opened]: the step waits for its turn. */
export async function promptedTurn(
  sessions: WorkflowSessions,
  opened: OpenedWorkflowSession,
  workspace: string,
  userId: string,
  prompt: string,
): Promise<Extract<ActionOutcome, { kind: 'waiting' }>> {
  const session = {
    id: opened.sessionId,
    conversation: opened.conversation,
    title: null,
    workspace,
    agent: opened.agent ?? null,
  };
  await sessions.prompt(session.id, userId, prompt);
  return { kind: 'waiting', wait: { kind: 'turn', reference: session.id }, session, prompt };
}

/** Who opens a session for a step: the run's owner, the run, the batch in course, the depth. */
export function openerOf(
  context: ActionContext,
): Pick<WorkflowSessionOpening, 'userId' | 'runId' | 'item' | 'depth'> {
  const { run, definition, step } = context;
  return {
    userId: run.userId,
    runId: run.id,
    item: itemAt(run, definition, step.name)?.index ?? null,
    depth: run.depth,
  };
}

/**
 * The session a step names (`session:`), when it is the run's — or why not (S-131); and live, unless
 * [closedIsFine] — closing what is closed already is done.
 */
function namedSession(
  context: ActionContext,
  sessions: WorkflowSessions,
  closedIsFine = false,
): StepSession | ActionOutcome {
  const id = requiredText(context, 'session');
  const session = runSession(context.run, id);
  if (session === null) {
    return failed('sessionFailed', { cause: 'notRunSession' });
  }
  if (!closedIsFine && !sessions.isLive(id, context.run.userId)) {
    return failed('sessionFailed', { cause: 'closed' });
  }
  return session;
}

function isOutcome(value: StepSession | ActionOutcome): value is ActionOutcome {
  return 'kind' in value;
}

/**
 * `session.prompt` (plan 32, B-26): a prompt to a session of the run, or of its trigger — never
 * another (S-131) —, into its queue when a turn runs; the output answers against the schema of the
 * session (D-25).
 */
export class SessionPromptAction implements ActionHandler {
  readonly action = 'session.prompt';

  constructor(private readonly sessions: WorkflowSessions) {}

  async start(context: ActionContext): Promise<ActionOutcome> {
    const session = namedSession(context, this.sessions);
    if (isOutcome(session)) {
      return session;
    }
    const prompt = promptText(context);
    await this.sessions.prompt(session.id, context.run.userId, prompt);
    return afterPrompt(session, waitForOf(context), prompt);
  }

  resume(context: ActionContext, fact: WaitFact): Promise<ActionOutcome> {
    const session = entrySession(context);
    if (session === null) {
      return Promise.resolve(failed('sessionFailed', { cause: 'noSession' }));
    }
    if (fact.kind === 'close') {
      return Promise.resolve(noWaitOutput(session));
    }
    const dialect = sessionDialect(context.run, context.definition, session.id);
    return Promise.resolve(turnOutcome(fact, session, dialect));
  }
}

/** `session.interrupt` and `session.close` (plan 32, B-26): on a session of the run, at once. */
export class SessionControlAction implements ActionHandler {
  constructor(
    readonly action: 'session.interrupt' | 'session.close',
    private readonly sessions: WorkflowSessions,
  ) {}

  async start(context: ActionContext): Promise<ActionOutcome> {
    const closing = this.action === 'session.close';
    const session = namedSession(context, this.sessions, closing);
    if (isOutcome(session)) {
      return session;
    }
    if (!closing) {
      await this.sessions.interrupt(session.id, context.run.userId);
    } else {
      await this.sessions.close(session.id, context.run.userId);
    }
    return { kind: 'succeeded', output: null, session };
  }
}

/** What a batch keeps while the architect reads its note — `null` when it is not consulting. */
function consultingOf(context: ActionContext): Consulting | null {
  const own = context.run.steps.find((entry) => entry.seq === context.seq);
  const consulting = own?.output?.['consulting'];
  return typeof consulting === 'object' && consulting !== null ? (consulting as Consulting) : null;
}

/** [context] with its entry holding [session] — the batch's, while its architect's turn is over. */
function withSession(context: ActionContext, session: StepSession | null): ActionContext {
  return {
    ...context,
    run: {
      ...context.run,
      steps: context.run.steps.map((entry) =>
        entry.seq === context.seq ? { ...entry, session } : entry,
      ),
    },
  };
}
