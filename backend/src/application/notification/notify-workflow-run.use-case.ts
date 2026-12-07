import type { UserId } from '@domain/auth';
import { PushMessage } from '@domain/notification';
import type { RecordNotificationUseCase } from './notification-history.use-cases';
import type { PushDispatcher } from './push-dispatcher';
import { forgetRefused, reachable } from './push-targets';
import type { PushAudience } from './ports/push-audience.port';
import type { PushTokenRegistry } from './ports/push-token-registry.port';

/** A notice a run of a workflow asked for (`notifyOn`): which run, which notice, and its metadata. */
export interface WorkflowRunNoticePush {
  readonly userId: UserId;
  readonly runId: string;
  readonly kind: string;
  readonly workflowName: string;
  readonly steps: number;
}

/** What a `notify` step sends its owner (plan 32, B-28): their own words, where they asked. */
export interface WorkflowStepMessage {
  readonly userId: UserId;
  readonly runId: string;
  /** The entry of the step — one message per entry, however often it is sent. */
  readonly seq: number;
  readonly workflowName: string;
  readonly message: string;
  readonly severity: 'info' | 'success' | 'warning' | 'error';
  readonly channels: readonly ('center' | 'push')[];
}

/** How long a step's message is on a phone: the lock screen shows a line, not a page. */
const PUSH_MESSAGE_MAX = 200;

/** Whether a screen of the user is watching a run right now (plan 32, B-30). */
export interface RunAudience {
  isWatchingRun(userId: string, runId: string): boolean;
}

/** What announcing a notice did. */
export interface WorkflowRunNoticeOutcome {
  readonly kept: boolean;
  readonly pushed: number;
  readonly silenced: boolean;
}

/** How the centre draws each notice: a failure, a warning, or news. */
const SEVERITY: Readonly<Record<string, 'info' | 'warning' | 'error'>> = {
  runFailed: 'error',
  budget80: 'warning',
};

/**
 * The notices of the runs of the workflows (plan 32, B-24, S-120, S-121): kept in the user's centre —
 * once per run and notice, by its client id —, and pushed to every approved phone **unless a screen
 * of theirs is watching that run**: they have already seen it. The words are ours, with the
 * workflow's name and the count of steps; never what a step said.
 */
export class NotifyWorkflowRunUseCase {
  constructor(
    private readonly record: RecordNotificationUseCase,
    private readonly audience: PushAudience,
    private readonly watchers: RunAudience,
    private readonly dispatcher: PushDispatcher,
    private readonly tokens: PushTokenRegistry,
  ) {}

  async execute(notice: WorkflowRunNoticePush): Promise<WorkflowRunNoticeOutcome> {
    await this.record.execute({
      userId: notice.userId,
      clientId: `workflow-${notice.runId}-${notice.kind}`,
      severity: SEVERITY[notice.kind] ?? 'info',
      messageKey: `notification.workflow.${notice.kind}`,
      params: { workflow: notice.workflowName, steps: notice.steps },
      count: 1,
    });

    if (this.watchers.isWatchingRun(notice.userId.value, notice.runId)) {
      return { kept: true, pushed: 0, silenced: true };
    }
    const pushed = await this.push(notice.userId, {
      runId: notice.runId,
      kind: notice.kind,
      workflow: notice.workflowName,
      steps: notice.steps,
    });
    return { kept: true, pushed, silenced: false };
  }

  /**
   * A `notify` step's message (plan 32, B-28, S-140): kept in the centre when it asks for it — once per
   * entry of the step —, and pushed when it asks for the phone, unless a screen of the owner watches
   * the run. A success is news to the centre, which knows info, warning and error.
   *
   * @returns the channels it reached
   */
  async message(step: WorkflowStepMessage): Promise<readonly ('center' | 'push')[]> {
    const reached: ('center' | 'push')[] = [];
    if (step.channels.includes('center')) {
      await this.record.execute({
        userId: step.userId,
        clientId: `workflow-${step.runId}-notify-${String(step.seq)}`,
        severity: step.severity === 'success' ? 'info' : step.severity,
        messageKey: 'notification.workflow.notify',
        params: { workflow: step.workflowName, message: step.message },
        count: 1,
      });
      reached.push('center');
    }
    if (step.channels.includes('push') && (await this.pushMessage(step)) > 0) {
      reached.push('push');
    }
    return reached;
  }

  private async pushMessage(step: WorkflowStepMessage): Promise<number> {
    if (this.watchers.isWatchingRun(step.userId.value, step.runId)) {
      return 0;
    }
    return this.push(step.userId, {
      runId: step.runId,
      kind: `notify-${String(step.seq)}`,
      workflow: step.workflowName,
      steps: 0,
      message: step.message.slice(0, PUSH_MESSAGE_MAX),
    });
  }

  /** [notice] to every approved phone of [userId] — how many it went to. */
  private async push(
    userId: UserId,
    notice: Parameters<typeof PushMessage.workflowRun>[1],
  ): Promise<number> {
    const targets = reachable(await this.audience.approvedDevices(userId));
    await Promise.all(
      targets.map((target) =>
        this.dispatcher.dispatch({
          key: `workflow:${notice.runId}:${notice.kind}`,
          requestId: notice.runId,
          userId,
          message: PushMessage.workflowRun(target, notice),
          deadline: null,
          onTokenRejected: () => forgetRefused(this.tokens, userId, target),
        }),
      ),
    );
    return targets.length;
  }

  /**
   * The folder a workflow watches went away (plan 32, B-48, S-247): said in the centre — once per
   * workflow and instant —, with the folder; it is watched again when it comes back.
   */
  async watchLost(userId: UserId, workflowId: string, folder: string, at: Date): Promise<void> {
    await this.record.execute({
      userId,
      clientId: `workflow-lost-${workflowId}-${String(at.getTime())}`,
      severity: 'warning',
      messageKey: 'notification.workflow.watchLost',
      params: { folder },
      count: 1,
    });
  }
}
