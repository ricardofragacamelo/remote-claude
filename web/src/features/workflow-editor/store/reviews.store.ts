import { create } from 'zustand';
import type { WorkflowBuilderFinding } from '@remote-claude/contracts';

/** A review of a version: asked and not answered yet, or what it said and found (plan 41, B-13). */
export type KeptReview =
  | {
      readonly kind: 'asked';
      /** The last turn and the last refusal when it was asked: what comes of it is neither. */
      readonly turn: string | null;
      readonly error: unknown;
    }
  | {
      readonly kind: 'done';
      readonly reply: string | null;
      readonly findings: readonly WorkflowBuilderFinding[];
    };

/**
 * The reviews of this page, by version: opening the activation of the same one again shows what was
 * found without asking twice (plan 41, S-76). In memory only, as the conversation that made them.
 */
interface Reviews {
  readonly byVersion: ReadonlyMap<string, KeptReview>;
  keep(version: string, review: KeptReview): void;
  forget(version: string): void;
}

/** The key of a version of a workflow. */
export function reviewKey(workflowId: string, version: number): string {
  return `${workflowId}:${String(version)}`;
}

export const useReviewsStore = create<Reviews>()((set) => ({
  byVersion: new Map(),
  keep: (version, review) => {
    set((state) => ({ byVersion: new Map(state.byVersion).set(version, review) }));
  },
  forget: (version) => {
    set((state) => {
      const byVersion = new Map(state.byVersion);
      byVersion.delete(version);
      return { byVersion };
    });
  },
}));
