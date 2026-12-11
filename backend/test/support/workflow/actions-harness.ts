import {
  DecisionRequestAction,
  NotifyAction,
  SessionControlAction,
  SessionPromptAction,
  SessionStartAction,
  WaitAction,
  WorkflowRunAction,
  WorkflowRunControls,
  WorkflowSessionNoCapacityError,
} from '@application/workflow';
import type {
  DecisionDesk,
  NotifyChannel,
  OpenedWorkflowSession,
  RunDecisionFact,
  WorkflowDecisionRequest,
  WorkflowMessage,
  WorkflowNotifier,
  WorkflowSessionOpening,
  WorkflowSessions,
} from '@application/workflow';
import { CEILINGS } from './workflows';
import { engineHarness, settle } from './engine-harness';

/** The sessions of the runs over memory: what was opened, prompted, interrupted and closed. */
export class FakeWorkflowSessions implements WorkflowSessions {
  readonly opened: WorkflowSessionOpening[] = [];
  readonly prompts: { readonly sessionId: string; readonly text: string }[] = [];
  readonly interrupted: string[] = [];
  readonly closed: string[] = [];
  readonly live = new Set<string>();
  /** How many sessions may be live at once — the installation's slots. */
  capacity = Number.POSITIVE_INFINITY;
  /** What the next open throws, once. */
  failWith: Error | null = null;
  private count = 0;

  open(opening: WorkflowSessionOpening): Promise<OpenedWorkflowSession> {
    const failure = this.failWith;
    if (failure !== null) {
      this.failWith = null;
      return Promise.reject(failure);
    }
    if (this.live.size >= this.capacity) {
      return Promise.reject(new WorkflowSessionNoCapacityError());
    }
    this.count += 1;
    const sessionId = `S${String(this.count)}`;
    this.live.add(sessionId);
    this.opened.push(opening);
    return Promise.resolve({
      sessionId,
      conversation: { engine: opening.engine ?? 'claude', id: `conv-${String(this.count)}` },
    });
  }

  prompt(sessionId: string, _userId: string, text: string): Promise<void> {
    if (!this.live.has(sessionId)) {
      return Promise.reject(new Error(`session ${sessionId} is not live`));
    }
    this.prompts.push({ sessionId, text });
    return Promise.resolve();
  }

  interrupt(sessionId: string): Promise<void> {
    this.interrupted.push(sessionId);
    return Promise.resolve();
  }

  close(sessionId: string): Promise<void> {
    this.closed.push(sessionId);
    this.live.delete(sessionId);
    return Promise.resolve();
  }

  isLive(sessionId: string): boolean {
    return this.live.has(sessionId);
  }

  /** Whether conversations reopen — the engine's `resume` (D-02). */
  resumable = true;
  /** The rules granted to reopened sessions (D-01). */
  readonly allowed: { sessionId: string; pattern: string; requestId: string }[] = [];

  canResume(): boolean {
    return this.resumable;
  }

  allowAgain(sessionId: string, _userId: string, pattern: string, requestId: string): void {
    this.allowed.push({ sessionId, pattern, requestId });
  }

  freeSlots(): number {
    return Math.max(0, Math.min(this.capacity, 1_000) - this.live.size);
  }
}

/** The notification module over memory: what each step said, and where it got to. */
export class FakeNotifier implements WorkflowNotifier {
  readonly messages: WorkflowMessage[] = [];
  /** Where a message gets to — the channels asked for, unless a test says otherwise. */
  reach: ((message: WorkflowMessage) => readonly NotifyChannel[]) | null = null;
  failing = false;

  notify(message: WorkflowMessage): Promise<readonly NotifyChannel[]> {
    if (this.failing) {
      return Promise.reject(new Error('the centre is down'));
    }
    this.messages.push(message);
    return Promise.resolve(this.reach?.(message) ?? message.channels);
  }
}

/** The box of decisions over memory: what was opened, and what it says of them. */
export class FakeDesk implements DecisionDesk {
  readonly opened: WorkflowDecisionRequest[] = [];
  readonly facts = new Map<string, RunDecisionFact>();
  /** The decisions withdrawn, with why (plan 34, B-18). */
  readonly superseded: { decisionId: string; reason: string }[] = [];

  supersede(decisionId: string, reason: string): Promise<void> {
    this.superseded.push({ decisionId, reason });
    return Promise.resolve();
  }

  open(request: WorkflowDecisionRequest): Promise<string> {
    const id = `D-${request.runId}-${String(request.seq)}-${request.escalation === true ? 'escalation' : String(request.attempt)}`;
    if (!this.facts.has(id)) {
      this.opened.push(request);
      this.facts.set(id, {
        id,
        title: request.title,
        status: 'open',
        answers: null,
        by: null,
        from: null,
        at: null,
      });
    }
    return Promise.resolve(id);
  }

  read(_userId: string, ids: readonly string[]): Promise<readonly RunDecisionFact[]> {
    return Promise.resolve(ids.flatMap((id) => this.facts.get(id) ?? []));
  }
}

/**
 * The engine with the actions of plan 32 (F5) in place of the scripted ones — over fake sessions,
 * notices and a fake box — and the controls of the runs.
 */
export function actionsHarness(options: { ceilings?: typeof CEILINGS } = {}) {
  const engine = engineHarness(options);
  const sessions = new FakeWorkflowSessions();
  const notifier = new FakeNotifier();
  const desk = new FakeDesk();
  for (const handler of [
    new SessionStartAction(sessions),
    new SessionPromptAction(sessions),
    new SessionControlAction('session.interrupt', sessions),
    new SessionControlAction('session.close', sessions),
    new NotifyAction(notifier),
    new DecisionRequestAction(desk, engine.clock),
    new WaitAction(engine.clock, engine.installation.matcher),
    new WorkflowRunAction(engine.index, engine.admission, engine.runs),
  ]) {
    engine.registry.replace(handler);
  }
  const controls = new WorkflowRunControls(
    engine.runs,
    engine.executor,
    sessions,
    engine.ids,
    engine.clock,
    options.ceilings ?? CEILINGS,
    { record: (entry) => Promise.resolve(void engine.trail.push(entry)) },
  );

  /** The turn [sessionId] of [runId] was waiting for ended — with [data] over a completed one. */
  async function turn(
    runId: string,
    sessionId: string,
    data: Readonly<Record<string, unknown>> = {},
  ): Promise<boolean> {
    const woke = await engine.executor.wake(runId, {
      kind: 'turn',
      reference: sessionId,
      data: {
        outcome: 'completed',
        structured: null,
        outputInvalid: false,
        lastMessage: 'done',
        costUsd: null,
        ...data,
      },
    });
    await settle();
    return woke;
  }

  /** [sessionId] of [runId] closed. */
  async function closed(runId: string, sessionId: string, reason = 'completed'): Promise<boolean> {
    const woke = await engine.executor.wake(runId, {
      kind: 'close',
      reference: sessionId,
      data: { reason },
    });
    await settle();
    return woke;
  }

  return { ...engine, sessions, notifier, desk, controls, turn, closed };
}

/** A workflow of [steps], run by hand, under [head]. */
export function steps(text: string, head = ''): string {
  return `format: remote-claude/workflow@1\nname: Acoes\ntrigger: { on: manual }\n${head}\nsteps:\n${text}\n`;
}

/** A `session.start` step called [name], with [extra] fields. */
export function sessionStart(name: string, extra = ''): string {
  return `  ${name}:\n    action: session.start\n    workspace: /home/user/project\n    prompt: "faça a tarefa de {{ run.id }}"\n    permissions: rules-then-human\n${extra}`;
}
