import type { UserId } from '@domain/auth';

/**
 * That a line was written to the trail — never what it says (plan 14, D-12): which table, its `seq`,
 * and whether it opens an invocation or a fact (`new`) or changes an invocation already listed
 * (`updated`: a decision, an outcome).
 */
export interface AuditNotice {
  readonly source: 'entries' | 'events';
  readonly seq: number;
  readonly change: 'new' | 'updated';
}

/**
 * Where the writers of the trail say that something was written, and where the live trail listens.
 *
 * In memory, and only a notice: nothing that writes receives a way to read, and nobody that listens
 * receives a line — the live trail reads the lines through the query, scoped by its caller.
 */
export interface AuditFeed {
  publish(userId: UserId, notice: AuditNotice): void;
  subscribe(listener: (userId: UserId, notice: AuditNotice) => void): () => void;
}

export const AUDIT_FEED = Symbol('AuditFeed');

/** The feed itself: a list of listeners, each told of every notice, in order. */
export class InMemoryAuditFeed implements AuditFeed {
  private readonly listeners = new Set<(userId: UserId, notice: AuditNotice) => void>();

  publish(userId: UserId, notice: AuditNotice): void {
    for (const listener of this.listeners) {
      listener(userId, notice);
    }
  }

  subscribe(listener: (userId: UserId, notice: AuditNotice) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

/** What a writer of the trail holds of the feed: the way to tell, never to listen. */
export type AuditNotifier = Pick<AuditFeed, 'publish'>;

/** A feed nobody listens to — what a writer built without one tells. */
export const SILENT_FEED: AuditNotifier = { publish: () => undefined };
