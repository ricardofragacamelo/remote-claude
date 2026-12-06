import {
  AuditViewForbiddenError,
  AuditViewLimitReachedError,
  AuditViewNameTakenError,
  AuditViewNotFoundError,
} from '@domain/audit';
import type { UserId } from '@domain/auth';
import type { Clock, IdGenerator } from '@domain/shared';
import type { AuditView, AuditViewStore } from './ports/audit-view.store';

/** How many views one user keeps, at most (S-104). */
export const AUDIT_VIEW_LIMIT = 50;

/** What saving a view needs. */
export interface SaveAuditView {
  readonly name: string;
  readonly filters: Readonly<Record<string, unknown>>;
  /** The key the client minted for this save: sent twice, it is one view (S-103). */
  readonly requestKey: string | null;
}

/** What changing a view may change. */
export interface ChangeAuditView {
  readonly name?: string | undefined;
  readonly filters?: Readonly<Record<string, unknown>> | undefined;
}

/**
 * The saved views of the trail (plan 14, B-23, D-10) — the user's own, kept on the server so they
 * follow the user from the browser to the phone.
 */
export class ManageAuditViewsUseCase {
  constructor(
    private readonly store: AuditViewStore,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  list(userId: UserId): Promise<readonly AuditView[]> {
    return this.store.listOf(userId.value);
  }

  /**
   * @throws {AuditViewLimitReachedError} past the ceiling of views (S-104)
   * @throws {AuditViewNameTakenError} a view of that name already exists (S-100)
   */
  async save(userId: UserId, command: SaveAuditView): Promise<AuditView> {
    if (command.requestKey !== null) {
      const repeated = await this.store.findByRequest(userId.value, command.requestKey);
      if (repeated !== null) {
        return repeated;
      }
    }

    if ((await this.store.countOf(userId.value)) >= AUDIT_VIEW_LIMIT) {
      throw new AuditViewLimitReachedError(AUDIT_VIEW_LIMIT);
    }

    const now = this.clock.now();
    const view: AuditView = {
      id: this.ids.next(),
      userId: userId.value,
      name: command.name.trim(),
      filters: command.filters,
      createdAt: now,
      updatedAt: now,
    };

    if ((await this.store.insert(view, command.requestKey)) === 'nameTaken') {
      throw new AuditViewNameTakenError(view.name);
    }
    return view;
  }

  /**
   * @throws {AuditViewNotFoundError} `404` (S-101)
   * @throws {AuditViewForbiddenError} `403` (S-102)
   * @throws {AuditViewNameTakenError} `409` (S-100)
   */
  async change(userId: UserId, viewId: string, change: ChangeAuditView): Promise<AuditView> {
    const current = await this.own(userId, viewId);
    const changed: AuditView = {
      ...current,
      name: change.name?.trim() ?? current.name,
      filters: change.filters ?? current.filters,
      updatedAt: this.clock.now(),
    };

    if ((await this.store.update(changed)) === 'nameTaken') {
      throw new AuditViewNameTakenError(changed.name);
    }
    return changed;
  }

  /**
   * @throws {AuditViewNotFoundError} `404`
   * @throws {AuditViewForbiddenError} `403`
   */
  async remove(userId: UserId, viewId: string): Promise<void> {
    await this.own(userId, viewId);
    await this.store.remove(viewId);
  }

  private async own(userId: UserId, viewId: string): Promise<AuditView> {
    const view = await this.store.find(viewId);

    if (view === null) {
      throw new AuditViewNotFoundError(viewId);
    }
    if (view.userId !== userId.value) {
      throw new AuditViewForbiddenError(viewId);
    }
    return view;
  }
}
