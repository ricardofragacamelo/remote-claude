import type { DeviceLocale } from '@domain/auth';
import type { PushKind } from '../value-objects/push-kind.value-object';

/**
 * What a permission push is allowed to say about the request it is about.
 *
 * Three fields, and the list is closed on purpose. This is what lets the tap open the right card
 * — the session, the request, and how long it is still worth opening — and it is **all** that
 * crosses. See {@link PushMessage}.
 */
export interface PermissionReference {
  readonly sessionId: string;
  readonly requestId: string;

  /** ISO-8601. The app shows the real state rather than a card that expired on the way (S-57). */
  readonly expiresAt: string;
}

/** Who a message is going to, as far as this domain is concerned. */
export interface PushTarget {
  readonly deviceId: string;

  /** The provider's token for that installation. Never logged, not even truncated. */
  readonly token: string;

  /** The language the payload is rendered in. It is the device's, not the connection's. */
  readonly locale: DeviceLocale;
}

/** The interpolation values the title and the body take. Never a path, never an output. */
export type PushParams = Readonly<Record<string, string>>;

/**
 * What a request asks of the person: leave to run a tool, or an answer to a question of the agent
 * (plan 24, D-22). It chooses the words; the tap opens the same screen either way.
 */
export type PushSubject = 'permission' | 'question' | 'handedOver';

/**
 * One notification, for one device.
 *
 * **It never carries the content of a file or the output of a command.** Not as a matter of
 * bytes: a push travels through somebody else's server, and this is the one message of the
 * product that a third party sees. The rule is enforced by construction rather than by review —
 * the only way to build one is through the factories below, which take a
 * {@link PermissionReference} and a closed set of parameters, so there is no field a caller could
 * put an output into (S-19, S-20). The one message that is not about a request — the device was
 * approved — carries nothing at all but the device it is going to.
 *
 * The **tag** is the `requestId`, and that is what makes one notification per request work: the
 * operating system replaces a notification with the same tag rather than stacking a second, and
 * the cancellation that follows names the same tag
 * ([D-15](../../../../docs/plans/02-mobile-approval/decisions.md#d-15--três-pedidos-na-bandeja)).
 * The approval's tag is the device's, apart from every request's; the test's is its own.
 */
export class PushMessage {
  private constructor(
    readonly kind: PushKind,
    readonly target: PushTarget,
    /** The request it is about, or `null` for a message about the device itself. */
    readonly reference: PermissionReference | null,
    readonly params: PushParams,
    readonly subject: PushSubject = 'permission',
  ) {}

  /**
   * Somebody has to decide something.
   *
   * @param params what the sentence interpolates — the tool's **name** and nothing from its input
   */
  static permissionRequested(
    target: PushTarget,
    reference: PermissionReference,
    params: PushParams,
  ): PushMessage {
    return new PushMessage('permissionRequested', target, reference, params);
  }

  /**
   * The agent asked the person something.
   *
   * It carries **nothing** of the question — not its text, not an option: a push passes through
   * somebody else's server, and the question is the agent's words about somebody's work
   * ([workflow §14](../../../../docs/discovery/02-workflow-de-sessoes.md)). The tap opens the same card.
   *
   * @param params what the sentence interpolates — the agent's **name**, nothing from the question
   */
  static questionAsked(
    target: PushTarget,
    reference: PermissionReference,
    params: PushParams,
  ): PushMessage {
    return new PushMessage('permissionRequested', target, reference, params, 'question');
  }

  /**
   * A question or a plan a workflow was answering comes back to the person (plan 35, B-07): the push
   * the claim held back, with words of its own — nothing of the question either.
   */
  static questionHandedOver(
    target: PushTarget,
    reference: PermissionReference,
    params: PushParams,
  ): PushMessage {
    return new PushMessage('permissionRequested', target, reference, params, 'handedOver');
  }

  /**
   * The question is over, however it ended.
   *
   * Silent and wordless: it exists so the app can take down what it already showed. A provider
   * cannot withdraw a notification, so the withdrawal has to be a message of its own.
   */
  static permissionResolved(target: PushTarget, reference: PermissionReference): PushMessage {
    return new PushMessage('permissionResolved', target, reference, {});
  }

  /**
   * The phone it is going to may decide from now on (plan 17, F3).
   *
   * Seen, not silent, and wordless beyond the fact: the sentence is the device's language, and
   * nothing else crosses.
   */
  static deviceApproved(target: PushTarget): PushMessage {
    return new PushMessage('deviceApproved', target, null, {});
  }

  /**
   * Does a notification reach this phone at all? — asked by its owner from the devices screen
   * (plan 17, D-06).
   *
   * Seen, and wordless beyond the question: no session, no request, no command, no file, no output
   * (S-49). Its tag is its own, apart from every request's and from the approval's: withdrawing a
   * permission never takes the test down, and the test never replaces a request in the tray (S-57).
   */
  static test(target: PushTarget): PushMessage {
    return new PushMessage('test', target, null, {});
  }

  /**
   * A threshold of a usage budget was crossed (plan 16, B-25, D-14): the threshold and the period,
   * and the alert's id for its tag — no amount, no folder, nothing of a conversation (S-108). Seen,
   * and one per crossing: its tag is the alert's, so the same alert never stacks twice.
   */
  static budgetAlert(
    target: PushTarget,
    alert: {
      readonly alertId: string;
      readonly threshold: number;
      readonly period: 'day' | 'month';
    },
  ): PushMessage {
    return new PushMessage('budgetAlert', target, null, {
      alertId: alert.alertId,
      threshold: String(alert.threshold),
      period: alert.period,
    });
  }

  /**
   * A decision of the box waits for the person (plan 31, B-10, D-05): its id for the deep link and
   * the tag, and **nothing** of the decision — its title may be the agent's words. The words are
   * ours and generic; a reminder says so (D-10).
   */
  static decision(target: PushTarget, decisionId: string, reminder: boolean): PushMessage {
    return new PushMessage('decision', target, null, {
      decisionId,
      reminder: reminder ? 'true' : 'false',
    });
  }

  /** The decision closed, however (D-13): silent, so the app takes down what it showed. */
  static decisionResolved(target: PushTarget, decisionId: string): PushMessage {
    return new PushMessage('decisionResolved', target, null, { decisionId });
  }

  /**
   * A run of a workflow reached what its `notifyOn` asked to be told of (plan 32, B-24, S-120): the
   * run for the deep link and the tag, the workflow's name and how many steps ran — never what a
   * step said. One per run and notice: the tag is both.
   */
  static workflowRun(
    target: PushTarget,
    notice: {
      readonly runId: string;
      readonly kind: string;
      readonly workflow: string;
      readonly steps: number;
      /** The owner's own words, from a `notify` step (plan 32, B-28) — absent on a notice of ours. */
      readonly message?: string;
      /**
       * The batch of a notice of a batch (plan 34, B-09): its label when a person wrote it, else
       * `#n` — never what the agent wrote — and how many batches the push folds.
       */
      readonly item?: string;
      readonly count?: number;
    },
  ): PushMessage {
    return new PushMessage('workflowRun', target, null, {
      runId: notice.runId,
      notice: notice.kind,
      workflow: notice.workflow,
      steps: String(notice.steps),
      ...(notice.message === undefined ? {} : { message: notice.message }),
      ...(notice.item === undefined ? {} : { item: notice.item }),
      ...(notice.count === undefined ? {} : { count: String(notice.count) }),
    });
  }

  /** The decision a message is about, or `null` for every other kind. */
  get decisionId(): string | null {
    return this.kind === 'decision' || this.kind === 'decisionResolved'
      ? (this.params['decisionId'] ?? null)
      : null;
  }

  /** What the operating system replaces, and what the cancellation names. */
  get tag(): string {
    const decisionId = this.decisionId;
    if (decisionId !== null) {
      return `decision:${decisionId}`;
    }
    if (this.kind === 'test') {
      return `test:${this.target.deviceId}`;
    }
    if (this.kind === 'budgetAlert') {
      return `budget:${this.params['alertId'] ?? ''}`;
    }
    if (this.kind === 'workflowRun') {
      // Both are always set by `workflowRun`; joined, a missing one would still be a tag.
      return ['workflow', this.params['runId'], this.params['notice']].join(':');
    }

    return this.reference === null ? `device:${this.target.deviceId}` : this.reference.requestId;
  }

  /** Whether this message is meant to be seen. The cancellation is not. */
  get isSilent(): boolean {
    return this.kind === 'permissionResolved' || this.kind === 'decisionResolved';
  }
}
