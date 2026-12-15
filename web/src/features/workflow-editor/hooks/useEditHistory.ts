import { useCallback, useEffect, useRef, useState } from 'react';

import type { TextModel } from '@/features/editor';
import { changed, openedHistory, versionOf } from '../lib/edit-history';
import type { HistoryState, HistoryWords } from '../lib/edit-history';

/** The most undos or redos one step through the history takes — a bound, never reached in use. */
const MOST_STEPS = 1_000;

/** The history of the edits of a model, and the ways to name the next edit, forget, and go back. */
export interface EditHistory {
  readonly state: HistoryState;
  /** The words of the edit about to happen — the change it makes reads them. */
  mark(words: HistoryWords): void;
  /** Forgets every edit: the text was replaced from elsewhere. */
  reset(): void;
  go(entry: number): void;
}

/**
 * The history of the edits of the text (plan 40, B-17; D-12), held by the model it is of: each change
 * the model tells is an edit with the words marked before it, typing, or a move on its own stack.
 */
export function useEditHistory(model: TextModel | null): EditHistory {
  const [edited, setEdited] = useState<{ model: TextModel; state: HistoryState } | null>(null);
  const pending = useRef<HistoryWords | null>(null);

  useEffect(() => {
    if (model === null) {
      return undefined;
    }
    const opened = model.version();
    return model.onDidChange(() => {
      const change = {
        version: model.version(),
        words: pending.current,
        now: Date.now(),
        undone: model.canRedo(),
      };
      pending.current = null;
      setEdited((before) => ({
        model,
        state: changed(before?.model === model ? before.state : openedHistory(opened), change),
      }));
    });
  }, [model]);

  const state =
    edited !== null && edited.model === model ? edited.state : openedHistory(model?.version() ?? 0);

  const go = useCallback(
    (entry: number) => {
      const target = versionOf(state, entry);
      if (model === null || target === null) {
        return;
      }
      const back = entry < state.current;
      for (let step = 0; step < MOST_STEPS && model.version() !== target; step += 1) {
        const before = model.version();
        if (back) {
          model.undo();
        } else {
          model.redo();
        }
        if (model.version() === before) {
          break;
        }
      }
    },
    [model, state],
  );

  return {
    state,
    mark: (words) => {
      pending.current = words;
    },
    reset: () => {
      if (model !== null) {
        setEdited({ model, state: openedHistory(model.version()) });
      }
    },
    go,
  };
}
