import { describe, expect, it } from 'vitest';

import { AUDIT_VIEW_LIMIT, ManageAuditViewsUseCase } from '@application/audit';
import type { AuditView, AuditViewStore, AuditViewWrite } from '@application/audit';
import {
  AuditViewForbiddenError,
  AuditViewLimitReachedError,
  AuditViewNameTakenError,
  AuditViewNotFoundError,
} from '@domain/audit';
import { UserId } from '@domain/auth';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import { SequentialIds } from '../../../support/fakes/sequential-ids';

const owner = UserId.create('auth|owner');
const stranger = UserId.create('auth|stranger');
const now = new Date('2026-12-05T10:00:00.000Z');

class MemoryStore implements AuditViewStore {
  readonly views = new Map<string, AuditView>();
  readonly requests = new Map<string, string>();

  listOf(userId: string): Promise<readonly AuditView[]> {
    return Promise.resolve([...this.views.values()].filter((view) => view.userId === userId));
  }
  countOf(userId: string): Promise<number> {
    return Promise.resolve(
      [...this.views.values()].filter((view) => view.userId === userId).length,
    );
  }
  find(viewId: string): Promise<AuditView | null> {
    return Promise.resolve(this.views.get(viewId) ?? null);
  }
  findByRequest(userId: string, requestKey: string): Promise<AuditView | null> {
    const id = this.requests.get(`${userId} ${requestKey}`);
    return Promise.resolve(id === undefined ? null : (this.views.get(id) ?? null));
  }
  insert(view: AuditView, requestKey: string | null): Promise<AuditViewWrite> {
    if (this.taken(view)) {
      return Promise.resolve('nameTaken');
    }
    this.views.set(view.id, view);
    if (requestKey !== null) {
      this.requests.set(`${view.userId} ${requestKey}`, view.id);
    }
    return Promise.resolve('written');
  }
  update(view: AuditView): Promise<AuditViewWrite> {
    if (this.taken(view)) {
      return Promise.resolve('nameTaken');
    }
    this.views.set(view.id, view);
    return Promise.resolve('written');
  }
  remove(viewId: string): Promise<void> {
    this.views.delete(viewId);
    return Promise.resolve();
  }
  private taken(view: AuditView): boolean {
    return [...this.views.values()].some(
      (other) => other.userId === view.userId && other.name === view.name && other.id !== view.id,
    );
  }
}

function setUp() {
  const store = new MemoryStore();
  return {
    store,
    views: new ManageAuditViewsUseCase(store, new SequentialIds(), new FixedClock(now)),
  };
}

/** The saved views — plan 14, B-23, D-10. */
describe('ManageAuditViewsUseCase', () => {
  it('saves a name with its filters, and lists them — S-99', async () => {
    const { views } = setUp();

    const saved = await views.save(owner, {
      name: '  shell this week ',
      filters: { kind: 'shell' },
      requestKey: null,
    });

    expect(saved).toMatchObject({
      name: 'shell this week',
      filters: { kind: 'shell' },
      createdAt: now,
    });
    expect(await views.list(owner)).toEqual([saved]);
    expect(await views.list(stranger)).toEqual([]);
  });

  it('a name taken is NAME_TAKEN, on a save and on a rename — S-100', async () => {
    const { views } = setUp();
    await views.save(owner, { name: 'a', filters: {}, requestKey: null });
    const b = await views.save(owner, { name: 'b', filters: {}, requestKey: null });

    await expect(
      views.save(owner, { name: 'a', filters: {}, requestKey: null }),
    ).rejects.toBeInstanceOf(AuditViewNameTakenError);
    await expect(views.change(owner, b.id, { name: 'a' })).rejects.toBeInstanceOf(
      AuditViewNameTakenError,
    );
  });

  it('a view gone is NOT_FOUND; somebody else`s is FORBIDDEN — S-101, S-102', async () => {
    const { views } = setUp();
    const theirs = await views.save(stranger, { name: 'x', filters: {}, requestKey: null });

    await expect(views.change(owner, 'nope', { name: 'y' })).rejects.toBeInstanceOf(
      AuditViewNotFoundError,
    );
    await expect(views.remove(owner, theirs.id)).rejects.toBeInstanceOf(AuditViewForbiddenError);
  });

  it('the same request key twice is one view — S-103', async () => {
    const { views, store } = setUp();

    const first = await views.save(owner, { name: 'once', filters: {}, requestKey: 'key-123456' });
    const again = await views.save(owner, { name: 'once', filters: {}, requestKey: 'key-123456' });

    expect(again).toEqual(first);
    expect(store.views.size).toBe(1);
  });

  it('past the ceiling is LIMIT_REACHED — S-104', async () => {
    const { views } = setUp();
    for (let index = 0; index < AUDIT_VIEW_LIMIT; index += 1) {
      await views.save(owner, { name: `v${String(index)}`, filters: {}, requestKey: null });
    }

    await expect(
      views.save(owner, { name: 'one more', filters: {}, requestKey: null }),
    ).rejects.toBeInstanceOf(AuditViewLimitReachedError);
  });

  it('renames, changes the filters and deletes — S-105', async () => {
    const { views } = setUp();
    const view = await views.save(owner, {
      name: 'a',
      filters: { kind: 'shell' },
      requestKey: null,
    });

    expect(await views.change(owner, view.id, { name: 'b' })).toMatchObject({
      name: 'b',
      filters: { kind: 'shell' },
    });
    expect(await views.change(owner, view.id, { filters: { kind: 'search' } })).toMatchObject({
      name: 'b',
      filters: { kind: 'search' },
    });
    await views.remove(owner, view.id);
    expect(await views.list(owner)).toEqual([]);
  });
});
