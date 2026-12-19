import { logger } from '@/shared/logging/logger';

/** The part of a `Storage` the drafts use — narrow, so a test hands in one that throws. */
export type DraftStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key'> & {
  readonly length: number;
};

/** A text not saved yet, kept by the browser (plan 42, D-09): never a token, never a credential. */
export interface WorkflowDraft {
  readonly text: string;
  /** The version the text was edited from. */
  readonly baseVersion: number;
  /** When it was kept, in milliseconds since the epoch. */
  readonly savedAt: number;
}

/** Every key of a draft starts with it, so the drafts of a person are found together. */
const PREFIX = 'workflowDraft:';

/** How long a draft is kept: 7 days (D-09). */
export const DRAFT_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

/** The most drafts a person keeps in one browser: past it, the oldest goes (D-09, S-87). */
export const DRAFTS_PER_USER = 20;

/** The key of the draft of [workflowId] of [userId]: one per person and workflow (S-89). */
export function draftKey(userId: string, workflowId: string): string {
  return `${PREFIX}${userId}:${workflowId}`;
}

/** [value] as a draft, or `undefined` when it is not one — written by hand, or by an older version. */
function draftOf(value: unknown): WorkflowDraft | undefined {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }
  const { text, baseVersion, savedAt } = value as Record<string, unknown>;
  return typeof text === 'string' && typeof baseVersion === 'number' && typeof savedAt === 'number'
    ? { text, baseVersion, savedAt }
    : undefined;
}

/** What went wrong with the storage — full, or blocked —, logged, never the text. */
function failed(op: string, error: unknown): void {
  logger.debug(
    { op: `workflowDraft.${op}`, outcome: 'unavailable', err: String(error) },
    'the drafts of the browser are unavailable',
  );
}

/**
 * The drafts of the editor in the browser's storage (plan 42, B-13, D-09): read, kept, forgotten,
 * past their 7 days dropped on reading, and at most 20 per person — the oldest leaves for a new one.
 * Every call answers what it could do: a storage that throws — full, blocked — is `false` or
 * `null`, logged, and the editor goes on without a draft (S-88).
 */
export class WorkflowDrafts {
  constructor(
    private readonly storage: () => DraftStorage,
    private readonly now: () => number = Date.now,
  ) {}

  /** The draft of [workflowId], dropped when older than 7 days (S-86); `null` with none. */
  read(userId: string, workflowId: string): WorkflowDraft | null | 'unavailable' {
    const key = draftKey(userId, workflowId);
    try {
      const raw = this.storage().getItem(key);
      const draft = raw === null ? undefined : draftOf(JSON.parse(raw));
      if (draft === undefined) {
        return null;
      }
      if (this.now() - draft.savedAt > DRAFT_LIFETIME_MS) {
        this.storage().removeItem(key);
        return null;
      }
      return draft;
    } catch (error) {
      failed('read', error);
      return 'unavailable';
    }
  }

  /** Keeps [text] as the draft of [workflowId] — the oldest of the person's leaves past 20 (S-87). */
  keep(userId: string, workflowId: string, text: string, baseVersion: number): boolean {
    try {
      const key = draftKey(userId, workflowId);
      this.makeRoom(userId, key);
      const draft: WorkflowDraft = { text, baseVersion, savedAt: this.now() };
      this.storage().setItem(key, JSON.stringify(draft));
      return true;
    } catch (error) {
      failed('keep', error);
      return false;
    }
  }

  /** Forgets the draft of [workflowId] — saved, or discarded. */
  forget(userId: string, workflowId: string): boolean {
    try {
      this.storage().removeItem(draftKey(userId, workflowId));
      return true;
    } catch (error) {
      failed('forget', error);
      return false;
    }
  }

  /** The other drafts of [userId], oldest first — the ones that may have to leave. */
  private othersOf(userId: string, kept: string): { key: string; savedAt: number }[] {
    const storage = this.storage();
    const mine = `${PREFIX}${userId}:`;
    const found: { key: string; savedAt: number }[] = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key === null || !key.startsWith(mine) || key === kept) {
        continue;
      }
      const raw = storage.getItem(key);
      found.push({ key, savedAt: draftOf(raw === null ? null : JSON.parse(raw))?.savedAt ?? 0 });
    }
    return found.sort((a, b) => a.savedAt - b.savedAt);
  }

  private makeRoom(userId: string, key: string): void {
    const others = this.othersOf(userId, key);
    for (const leaving of others.slice(0, Math.max(0, others.length - (DRAFTS_PER_USER - 1)))) {
      this.storage().removeItem(leaving.key);
    }
  }
}
