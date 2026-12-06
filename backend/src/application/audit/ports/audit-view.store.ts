/** A saved view of the trail, as it is kept (plan 14, B-23). */
export interface AuditView {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly filters: Readonly<Record<string, unknown>>;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/** What came of writing a view: written, or refused by a unique key the database holds. */
export type AuditViewWrite = 'written' | 'nameTaken';

/**
 * Where the saved views live — apart from the trail: a view is a preference, mutable and deletable.
 * The database holds both unique keys, so two tabs saving the same name at once cannot both win.
 */
export interface AuditViewStore {
  listOf(userId: string): Promise<readonly AuditView[]>;
  countOf(userId: string): Promise<number>;
  /** The view with this id, whoever it belongs to — the caller decides what to say about it. */
  find(viewId: string): Promise<AuditView | null>;
  /** The view a save request already wrote, when the client sends its key again. */
  findByRequest(userId: string, requestKey: string): Promise<AuditView | null>;
  insert(view: AuditView, requestKey: string | null): Promise<AuditViewWrite>;
  update(view: AuditView): Promise<AuditViewWrite>;
  remove(viewId: string): Promise<void>;
}

export const AUDIT_VIEW_STORE = Symbol('AuditViewStore');
