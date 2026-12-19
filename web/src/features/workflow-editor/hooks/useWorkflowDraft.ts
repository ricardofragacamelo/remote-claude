import { useEffect, useMemo, useState } from 'react';

import { useAuthStore } from '@/features/auth';
import { logger } from '@/shared/logging/logger';
import { WorkflowDrafts } from '../lib/workflow-draft';
import type { DraftStorage, WorkflowDraft } from '../lib/workflow-draft';

/** How long the text rests before it is kept as a draft (D-09, S-82). */
export const DRAFT_PAUSE_MS = 2_000;

/** The draft of the editor, as the screen offers it. */
export interface DraftControl {
  /** The draft found on opening, while it waits for an answer — `null` with none. */
  readonly offered: WorkflowDraft | null;
  /** The draft was written over a version that is not the latest any more (S-85). */
  readonly stale: boolean;
  /** The storage of the browser said no — full, or blocked; said once (S-88). */
  readonly unavailable: boolean;
  /** The text of the draft, its offer closed — the caller puts it in the editor (S-84). */
  recover(): string | null;
  /** The draft forgotten, its offer closed (S-84). */
  discard(): void;
}

const browser = (): DraftStorage => globalThis.localStorage;

/** What keeping a draft needs to know. */
interface Keeping {
  readonly userId: string;
  readonly workflowId: string;
  readonly text: string;
  readonly version: number;
  readonly dirty: boolean;
}

/** What opening the editor found — read once, in the render the text is first there. */
type Found = WorkflowDraft | null | 'unavailable' | undefined;

/** The draft found on opening, when it says something the text does not (S-83). */
function useFound(
  drafts: WorkflowDrafts,
  userId: string | null,
  workflowId: string,
  text: string | null,
): Found {
  const [found, setFound] = useState<Found>(undefined);
  if (found === undefined && userId !== null && text !== null) {
    const read = drafts.read(userId, workflowId);
    setFound(read !== 'unavailable' && read?.text === text ? null : read);
  }
  return found;
}

/** Keeps [text] after 2 s of rest while it is not saved, forgets it once it is (S-82); `false` refused. */
function useKeeping(drafts: WorkflowDrafts, keeping: Keeping | null): boolean {
  const [refused, setRefused] = useState(false);
  useEffect(() => {
    if (keeping === null) {
      return undefined;
    }
    const { userId, workflowId, text, version, dirty } = keeping;
    if (!dirty) {
      drafts.forget(userId, workflowId);
      return undefined;
    }
    const timer = setTimeout(() => {
      if (!drafts.keep(userId, workflowId, text, version)) {
        setRefused(true);
      }
    }, DRAFT_PAUSE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [drafts, keeping]);
  return refused;
}

/** The draft a finding offers — none while reading, or when the storage refused. */
function draftOf(found: Found): WorkflowDraft | null {
  return found === 'unavailable' || found === undefined ? null : found;
}

/** Whether [offered] was written over another version than the one the editor read (S-85). */
function staleOf(offered: WorkflowDraft | null, version: number | null): boolean {
  return offered !== null && version !== null && offered.baseVersion !== version;
}

/** What keeping needs — `null` while the person, the text or its version is not known yet. */
function keepingOf(
  userId: string | null,
  workflowId: string,
  text: string | null,
  version: number | null,
  dirty: boolean,
): Keeping | null {
  return userId === null || text === null || version === null
    ? null
    : { userId, workflowId, text, version, dirty };
}

/**
 * The text not saved, kept by the browser (plan 42, B-13, D-09): after 2 s of rest, when it differs
 * from the saved one (S-82); forgotten on saving and on discarding. Opening the editor with a draft
 * offers it (S-83), saying when its base is not the latest version (S-85). One draft per person and
 * workflow (S-89).
 */
export function useWorkflowDraft(
  workflowId: string,
  text: string | null,
  dirty: boolean,
  version: number | null,
  storage: () => DraftStorage = browser,
): DraftControl {
  const userId = useAuthStore((state) => state.session?.userId ?? null);
  const drafts = useMemo(() => new WorkflowDrafts(storage), [storage]);
  const found = useFound(drafts, userId, workflowId, text);
  const [answered, setAnswered] = useState(false);
  const offered = draftOf(found);
  const waiting = offered !== null && !answered;
  // While an offer waits, the text on screen is not the person's work yet: nothing is kept over it.
  const keeping = useMemo(
    () => (waiting ? null : keepingOf(userId, workflowId, text, version, dirty)),
    [waiting, userId, workflowId, text, version, dirty],
  );
  const refused = useKeeping(drafts, keeping);

  useEffect(() => {
    if (offered !== null) {
      logger.debug(
        { op: 'workflowEditor.draft', workflowId, outcome: 'found', base: offered.baseVersion },
        'a draft of the workflow was found',
      );
    }
  }, [offered, workflowId]);

  return {
    offered: waiting ? offered : null,
    stale: staleOf(offered, version),
    unavailable: refused || found === 'unavailable',
    recover: () => {
      setAnswered(true);
      return offered?.text ?? null;
    },
    discard: () => {
      setAnswered(true);
      if (userId !== null) {
        drafts.forget(userId, workflowId);
      }
    },
  };
}
