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
    const targets = reachable(await this.audience.approvedDevices(notice.userId));
    await Promise.all(
      targets.map((target) =>
        this.dispatcher.dispatch({
          key: `workflow:${notice.runId}:${notice.kind}`,
          requestId: notice.runId,
          userId: notice.userId,
          message: PushMessage.workflowRun(target, {
            runId: notice.runId,
            kind: notice.kind,
            workflow: notice.workflowName,
            steps: notice.steps,
          }),
          deadline: null,
          onTokenRejected: () => forgetRefused(this.tokens, notice.userId, target),
        }),
      ),
    );
    return { kept: true, pushed: targets.length, silenced: false };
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
