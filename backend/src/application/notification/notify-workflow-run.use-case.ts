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
  /**
   * The batch of a notice of a batch (plan 34, B-09): its place, and its label only when a person
   * wrote it (D-07).
   */
  readonly item?: { readonly index: number; readonly label: string | null };
}

/** How long the batches of a run done one after the other are one push (plan 34, S-40). */
export const ITEM_PUSH_WINDOW_MS = 60_000;

/** The notices of a batch: one per batch in the centre, and pushes that fold into one. */
const ITEM_NOTICES = new Set(['itemDone', 'itemFailed']);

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
  itemFailed: 'warning',
};

/**
 * The key and the parameters of a notice in the centre — a batch named by its label when a person
 * wrote it, by its number otherwise (S-39).
 */
function centreMessage(notice: WorkflowRunNoticePush): {
  readonly messageKey: string;
  readonly params: Readonly<Record<string, string | number>>;
} {
  const base = { workflow: notice.workflowName, steps: notice.steps };
  const item = notice.item;
  if (item === undefined || !ITEM_NOTICES.has(notice.kind)) {
    return { messageKey: `notification.workflow.${notice.kind}`, params: base };
  }
  return item.label === null
    ? {
        messageKey: `notification.workflow.${notice.kind}Number`,
        params: { ...base, number: item.index + 1 },
      }
    : {
        messageKey: `notification.workflow.${notice.kind}`,
        params: { ...base, label: item.label },
      };
}

/**
 * The notices of the runs of the workflows (plan 32, B-24, S-120, S-121): kept in the user's centre —
 * once per run and notice, by its client id —, and pushed to every approved phone **unless a screen
 * of theirs is watching that run**: they have already seen it. The words are ours, with the
 * workflow's name and the count of steps; never what a step said.
 */
/** The words of a missed time of a schedule, by why (plan 37, B-13) — any other is the plain one. */
const SCHEDULE_MISSED: Readonly<Record<string, string>> = {
  backendDown: 'notification.workflow.scheduleMissedBackendDown',
  concurrency: 'notification.workflow.scheduleMissedConcurrency',
  paused: 'notification.workflow.scheduleMissedPaused',
  rate: 'notification.workflow.scheduleMissedRate',
  workspaceBusy: 'notification.workflow.scheduleMissedWorkspaceBusy',
};

export class NotifyWorkflowRunUseCase {
  constructor(
    private readonly record: RecordNotificationUseCase,
    private readonly audience: PushAudience,
    private readonly watchers: RunAudience,
    private readonly dispatcher: PushDispatcher,
    private readonly tokens: PushTokenRegistry,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** The last push of batches of each run and notice: when, and how many it already folded. */
  private readonly itemPushes = new Map<string, { at: number; count: number }>();

  async execute(notice: WorkflowRunNoticePush): Promise<WorkflowRunNoticeOutcome> {
    const item = notice.item;
    await this.record.execute({
      userId: notice.userId,
      // One per batch: the centre keeps each of them; one per run and notice for the others.
      clientId: `workflow-${notice.runId}-${notice.kind}${item === undefined ? '' : `-${String(item.index)}`}`,
      severity: SEVERITY[notice.kind] ?? 'info',
      ...centreMessage(notice),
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
      ...this.itemFields(notice),
    });
    return { kept: true, pushed, silenced: false };
  }

  /**
   * What a push of a batch says (S-38…S-40): the label a person wrote, or its number; and how many
   * batches of the run it folds — the next one within {@link ITEM_PUSH_WINDOW_MS} takes the place
   * of the last (the same tag), saying how many.
   */
  private itemFields(notice: WorkflowRunNoticePush): { item?: string; count?: number } {
    const item = notice.item;
    if (item === undefined || !ITEM_NOTICES.has(notice.kind)) {
      return {};
    }
    const key = `${notice.runId}:${notice.kind}`;
    const at = this.now().getTime();
    const last = this.itemPushes.get(key);
    const count = last !== undefined && at - last.at < ITEM_PUSH_WINDOW_MS ? last.count + 1 : 1;
    this.itemPushes.set(key, { at, count });
    return { item: item.label ?? `#${String(item.index + 1)}`, count };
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
  /**
   * A time of a `schedule` did not fire (plan 37, B-13, S-85): said in the centre, at low priority and
   * with no push — one entry per miss, worded by why, with how many times it stands for.
   */
  async scheduleMissed(
    userId: UserId,
    workflowId: string,
    missed: {
      readonly workflow: string;
      readonly at: Date;
      readonly reason: string;
      readonly skipped: number;
    },
  ): Promise<void> {
    await this.record.execute({
      userId,
      clientId: `workflow-missed-${workflowId}-${String(missed.at.getTime())}`,
      severity: 'info',
      messageKey: SCHEDULE_MISSED[missed.reason] ?? 'notification.workflow.scheduleMissed',
      params: { workflow: missed.workflow, times: missed.skipped + 1 },
      count: 1,
    });
  }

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
