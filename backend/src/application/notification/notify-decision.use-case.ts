import type { UserId } from '@domain/auth';
import { PushMessage } from '@domain/notification';
import type { PushTarget } from '@domain/notification';
import type { PushDispatcher } from './push-dispatcher';
import { forgetRefused, reachable } from './push-targets';
import type { NotificationRegistry } from './notification-registry';
import type { PushTokenRegistry } from './ports/push-token-registry.port';
import type { PushAudience } from './ports/push-audience.port';

/** Which decision, of whom. Nothing of what it asks: a push passes through somebody else's server. */
export interface DecisionPush {
  readonly userId: UserId;
  readonly decisionId: string;
}

/** What announcing a decision did. */
export type DecisionNotifyOutcome =
  'announced' | 'nobodyToTell' | 'alreadyAnnounced' | 'alreadyClosed';

/** How many closed decisions are remembered, for an announcement that arrives after its close. */
const CLOSED_MEMORY = 1_000;

/**
 * Telling the phones about a decision of the box (plan 31, B-10, D-13).
 *
 * **One push per decision**, to every approved device, with the tag `decision:<id>` and generic words
 * (D-05) — the title of a decision may be the agent's text, and it is read after opening, on the
 * authenticated screen. Unlike a permission, "somebody is watching" does not apply: a decision is
 * not of a session. Withdrawn by the same tag when it closes. A decision that closed before its push
 * went out sends nothing (S-59); the same decision opened again by its key sends nothing twice
 * (S-60). A reminder is one more message under the same tag (D-10).
 */
export class NotifyDecisionUseCase {
  private readonly closed: string[] = [];

  constructor(
    private readonly audience: PushAudience,
    private readonly dispatcher: PushDispatcher,
    private readonly tokens: PushTokenRegistry,
    private readonly registry: NotificationRegistry,
  ) {}

  async opened(push: DecisionPush): Promise<DecisionNotifyOutcome> {
    return this.announce(push, false);
  }

  /** A step of the reminders is due (D-10): the same tag, the words of a reminder. */
  async reminded(push: DecisionPush): Promise<DecisionNotifyOutcome> {
    this.registry.take(keyOf(push.decisionId));
    return this.announce(push, true);
  }

  /**
   * The decision closed, however (D-13): the notification goes — the retries first, then a silent
   * withdrawal to exactly the devices that were told.
   *
   * @returns how many devices were told to take it down
   */
  async closedDecision(push: DecisionPush): Promise<number> {
    const key = keyOf(push.decisionId);
    this.rememberClosed(push.decisionId);
    const targets = this.registry.take(key);

    await this.dispatcher.stop(announcementOf(push.decisionId));
    await Promise.all(
      targets.map((target) =>
        this.dispatcher.dispatch({
          key: `${key}:withdraw`,
          requestId: push.decisionId,
          userId: push.userId,
          message: PushMessage.decisionResolved(target, push.decisionId),
          deadline: null,
          onTokenRejected: () => this.forget(push.userId, target),
        }),
      ),
    );

    return targets.length;
  }

  private async announce(push: DecisionPush, reminder: boolean): Promise<DecisionNotifyOutcome> {
    const key = keyOf(push.decisionId);
    if (this.registry.has(key)) {
      return 'alreadyAnnounced';
    }

    const targets = reachable(await this.audience.approvedDevices(push.userId));
    if (this.closed.includes(push.decisionId)) {
      return 'alreadyClosed';
    }
    if (targets.length === 0) {
      return 'nobodyToTell';
    }

    // Recorded before the provider is reached: two deliveries together would both send.
    this.registry.remember(key, targets);
    await Promise.all(
      targets.map((target) =>
        this.dispatcher.dispatch({
          key: announcementOf(push.decisionId),
          requestId: push.decisionId,
          userId: push.userId,
          message: PushMessage.decision(target, push.decisionId, reminder),
          // A decision has no deadline by default (D-09); the attempts bound the retries.
          deadline: null,
          onTokenRejected: () => this.forget(push.userId, target),
        }),
      ),
    );

    return 'announced';
  }

  private rememberClosed(decisionId: string): void {
    this.closed.push(decisionId);
    if (this.closed.length > CLOSED_MEMORY) {
      this.closed.shift();
    }
  }

  private forget(userId: UserId, target: PushTarget): Promise<void> {
    return forgetRefused(this.tokens, userId, target);
  }
}

/** The registry key of a decision's notification — apart from every permission request's. */
function keyOf(decisionId: string): string {
  return `decision:${decisionId}`;
}

/** The dispatch group of a decision's announcement — what its withdrawal stops. */
function announcementOf(decisionId: string): string {
  return `decision:${decisionId}:announce`;
}
