import { create } from 'zustand';

import type { DecisionDraft } from '../types/decision';

/**
 * What was chosen so far on each card, by decision — in memory, for as long as the tab lives (B-12):
 * a card that re-renders, a list that reloads, an answer that failed on the network keep it.
 */
interface DecisionDraftsState {
  readonly drafts: Readonly<Record<string, DecisionDraft>>;
  save(decisionId: string, draft: DecisionDraft): void;
  forget(decisionId: string): void;
}

export const useDecisionDrafts = create<DecisionDraftsState>((set) => ({
  drafts: {},
  save: (decisionId, draft) => {
    set((state) => ({ drafts: { ...state.drafts, [decisionId]: draft } }));
  },
  forget: (decisionId) => {
    set((state) => {
      const rest = { ...state.drafts };
      delete rest[decisionId];
      return { drafts: rest };
    });
  },
}));
