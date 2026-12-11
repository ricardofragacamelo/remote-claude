import {
  HANDOFF_DIALECT,
  handoffOf,
  isHandoff,
  jsonSchemaOf,
  outputMismatch,
  stepOf,
} from '@domain/workflow';
import type { WorkflowDefinition } from '@domain/workflow';
import type {
  ActionContext,
  ActionHandler,
  ActionOutcome,
  StepSession,
  WaitFact,
} from '../ports/workflow-action.port';
import { WorkflowSessionNoCapacityError } from '../ports/workflow-sessions.port';
import type {
  OpenedWorkflowSession,
  PermissionProfile,
  WorkflowAllowItem,
  WorkflowSessionOpening,
  WorkflowSessions,
} from '../ports/workflow-sessions.port';
import type { StoredRun } from '../ports/workflow-run.repository';
import { itemAt } from '../run-items';
import {
  entrySession,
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

  constructor(private readonly sessions: WorkflowSessions) {}

  async start(context: ActionContext): Promise<ActionOutcome> {
    await context.claimSession();
    return this.openAndPrompt(context);
  }

  async resume(context: ActionContext, fact: WaitFact): Promise<ActionOutcome> {
    if (fact.kind === 'capacity') {
      return this.openAndPrompt(context);
    }
    const session = entrySession(context);
    if (session === null) {
      return failed('sessionFailed', { cause: 'noSession' });
    }
    if (fact.kind === 'close') {
      return noWaitOutput(session);
    }
    const outcome = turnOutcome(fact, session, dialectOf(context.step.fields));
    if (outcome.kind === 'succeeded' && context.step.fields['closeAfter'] !== false) {
      await this.sessions.close(session.id, context.run.userId);
    }
    return outcome;
  }

  private async openAndPrompt(context: ActionContext): Promise<ActionOutcome> {
    const { run, step, definition } = context;
    const engine = rawText(step, 'engine') ?? definition.engine;
    const workspace = workFolderIn(run, requiredText(context, 'workspace'));
    const prompt = requiredText(context, 'prompt');
    const resumeId = textField(context, 'resume');
    const dialect = dialectOf(step.fields);
    let opened;
    try {
      opened = await this.sessions.open({
        ...openerOf(context),
        workspace,
        engine,
        model: rawText(step, 'model'),
        effort: rawText(step, 'effort'),
        permissions: step.fields['permissions'] as PermissionProfile,
        allow: allowOf(step.fields),
        outputSchema: dialect === null ? null : jsonSchemaOf(dialect),
        resume:
          context.resume?.conversation ?? (resumeId === null ? null : { engine, id: resumeId }),
      });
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
    };
    await this.sessions.prompt(session.id, run.userId, prompt);
    return afterPrompt(session, waitForOf(context), prompt);
  }
}

/** A short session that only reads and answers in [dialect] — a diagnosis, a review (plan 34). */
export function readOnlyOpening(
  context: ActionContext,
  workspace: string,
  dialect: Readonly<Record<string, unknown>>,
): WorkflowSessionOpening {
  return {
    ...openerOf(context),
    workspace,
    engine: context.definition.engine,
    model: null,
    effort: null,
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
): Promise<ActionOutcome> {
  const session = {
    id: opened.sessionId,
    conversation: opened.conversation,
    title: null,
    workspace,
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
    const prompt = requiredText(context, 'prompt');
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
