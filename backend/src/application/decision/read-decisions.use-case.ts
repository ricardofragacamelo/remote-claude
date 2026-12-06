import type { UserId } from '@domain/auth';
import {
  compareOpenDecisions,
  DecisionNotFoundError,
  DecisionNotOwnedError,
} from '@domain/decision';
import type { Clock } from '@domain/shared';
import { foundDecision, ownedDecision } from './decision-lookup';
import { projectedRequestId, projectedView, viewOf } from './decision-view';
import type { DecisionView } from './decision-view';
import type { DecisionRepository } from './ports/decision.repository';
import type { PendingPermissions } from './ports/pending-permissions.port';

/** How many closed decisions a page of `recent` carries. */
export const RECENT_DECISIONS_PAGE = 50;

/** A page of the box. */
export interface DecisionListing {
  readonly items: readonly DecisionView[];
  /** How many wait, whatever the page shows. */
  readonly open: number;
  readonly nextCursor: string | null;
}

/**
 * Reading the box (B-07, B-08): what waits — the opened decisions and the pending requests of the
 * sessions, in one list, in the order of D-15 and D-25 — and what was closed recently; one decision,
 * open or with how it ended.
 */
export class ReadDecisionsUseCase {
  constructor(
    private readonly decisions: DecisionRepository,
    private readonly pending: PendingPermissions,
  ) {}

  /** Everything that waits for this person, in the order of the box. */
  async open(userId: UserId): Promise<DecisionListing> {
    const items = await this.waiting(userId);

    return { items, open: items.length, nextCursor: null };
  }

  /** The closed decisions, newest first, with how many still wait. */
  async recent(userId: UserId, cursor: string | null): Promise<DecisionListing> {
    const [page, waiting] = await Promise.all([
      this.decisions.recentOf(userId, cursor, RECENT_DECISIONS_PAGE),
      this.waiting(userId),
    ]);

    return {
      items: page.decisions.map(viewOf),
      open: waiting.length,
      nextCursor: page.nextCursor,
    };
  }

  /**
   * One decision.
   *
   * @throws {DecisionNotFoundError} none with that id — a projected request no longer pending included
   * @throws {DecisionNotOwnedError} somebody else's
   */
  async one(userId: UserId, decisionId: string): Promise<DecisionView> {
    const requestId = projectedRequestId(decisionId);
    const view =
      requestId === null ? await this.opened(decisionId) : this.projected(decisionId, requestId);

    if (view.userId !== userId.value) {
      throw new DecisionNotOwnedError(decisionId);
    }

    return view;
  }

  private async waiting(userId: UserId): Promise<readonly DecisionView[]> {
    const opened = (await this.decisions.openOf(userId)).map(viewOf);
    const projected = this.pending.pendingOf(userId.value).map((request) => projectedView(request));

    return [...opened, ...projected].sort(compareOpenDecisions);
  }

  private async opened(decisionId: string): Promise<DecisionView> {
    return viewOf(await foundDecision(this.decisions, decisionId));
  }

  private projected(decisionId: string, requestId: string): DecisionView {
    const request = this.pending.find(requestId);
    if (request === null) {
      throw new DecisionNotFoundError(decisionId);
    }

    return projectedView(request);
  }
}

/**
 * "Seen" (D-11, D-24): a screen opened the decision. The first time is the one kept; on a projected
 * request, nothing — no write and no lookup, so the answer says nothing of whether it exists.
 */
export class MarkDecisionSeenUseCase {
  constructor(
    private readonly decisions: DecisionRepository,
    private readonly clock: Clock,
  ) {}

  /**
   * @throws {DecisionNotFoundError} no opened decision with that id
   * @throws {DecisionNotOwnedError} somebody else's
   */
  async execute(userId: UserId, decisionId: string): Promise<void> {
    if (projectedRequestId(decisionId) !== null) {
      return;
    }

    await ownedDecision(this.decisions, decisionId, userId);
    await this.decisions.markSeen(userId, decisionId, this.clock.now());
  }
}
