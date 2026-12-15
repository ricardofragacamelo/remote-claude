import { useCallback, useEffect, useState } from 'react';

import type { CodeEditorEngine, TextModel } from '@/features/editor';
import { logger } from '@/shared/logging/logger';
import type { HistoryState, HistoryWords } from '../lib/edit-history';
import { historyWords } from '../lib/history-words';
import { applyOperation } from '../lib/workflow-document';
import type { DocumentOperation, OperationResult } from '../lib/workflow-document';
import { openedVersion } from '../lib/workflow-models';
import { useEditHistory } from './useEditHistory';
import { useWorkflowModel } from './useWorkflowModel';

/** The text of a workflow being edited, and what the canvas does to it. */
export interface WorkflowDocument {
  readonly model: TextModel | null;
  /** The text as it is now. */
  readonly text: string;
  /** The text is not the one saved — undoing back to it is clean again (S-44). */
  readonly dirty: boolean;
  /** One gesture of the canvas, as **one** edit of the text (S-43). */
  apply(operation: DocumentOperation): OperationResult;
  /** Whether there is something to undo, and to redo — what the buttons of the bar follow (plan 39, S-45). */
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  undo(): void;
  redo(): void;
  /** The text now is the one saved. */
  saved(): void;
  /**
   * Puts [text] in place of the text as **one** edit, kept in the history — a proposal of the assistant
   * applied (plan 38, S-72). The same text again changes nothing (S-76).
   */
  replace(text: string): void;
  /** Replaces the text with one saved elsewhere, forgetting the history — a conflict resolved, a restore. */
  reload(text: string): void;
  /** The history of the edits, and going back or forth to one of them (plan 40, B-17). */
  readonly history: HistoryState;
  go(entry: number): void;
}

/** The words of a proposal of the assistant applied — the one edit that is no gesture (S-82). */
const PROPOSAL: HistoryWords = { key: 'workflowEditor.history.proposal' };

/** What the screen last heard of a model — tied to the model it heard it of. */
interface Heard {
  readonly model: TextModel;
  readonly text: string;
  readonly version: number;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
}

/**
 * The text as the source of truth (plan 36, B-10; D-01, D-09): it lives in one model of the editor of
 * plan 07 — Monaco from `md` up, the simplified mode below (S-46) — and the canvas edits it with one
 * edit per gesture, so Ctrl+Z undoes the gesture whole, from either side. "Dirty" is "the version of
 * the model is not the one saved" (S-44).
 */
export function useWorkflowDocument(
  engine: CodeEditorEngine | null,
  workflowId: string,
  source: string,
): WorkflowDocument {
  const [opened] = useState(source);
  const model = useWorkflowModel(engine, workflowId, opened);
  const [heard, setHeard] = useState<Heard | null>(null);
  const [baseline, setBaseline] = useState<{
    readonly model: TextModel;
    readonly version: number;
  } | null>(null);
  const edits = useEditHistory(model);

  useEffect(() => {
    if (model === null) {
      return undefined;
    }
    return model.onDidChange(() => {
      setHeard({
        model,
        text: model.getValue(),
        version: model.version(),
        canUndo: model.canUndo(),
        canRedo: model.canRedo(),
      });
    });
  }, [model]);

  const now = heard !== null && heard.model === model ? heard : null;
  const history = now ?? { canUndo: false, canRedo: false };
  const savedVersion =
    baseline !== null && baseline.model === model
      ? baseline.version
      : model === null
        ? null
        : openedVersion(model);

  const apply = useCallback(
    (operation: DocumentOperation): OperationResult => {
      if (model === null) {
        return { kind: 'refused', reason: 'unreadable' };
      }
      const result = applyOperation(model.getValue(), operation);
      logger.debug(
        { op: 'workflowEditor.operation', operation: operation.kind, outcome: result.kind },
        'canvas gesture',
      );
      if (result.kind === 'edited') {
        edits.mark(historyWords(operation));
        model.setValue(result.text);
      }
      return result;
    },
    [model, edits],
  );

  return {
    model,
    text: now?.text ?? opened,
    dirty: now !== null && now.version !== savedVersion,
    apply,
    canUndo: history.canUndo,
    canRedo: history.canRedo,
    undo: () => {
      model?.undo();
    },
    redo: () => {
      model?.redo();
    },
    replace: (next) => {
      if (model !== null && model.getValue() !== next) {
        logger.debug({ op: 'workflowEditor.replace', chars: next.length }, 'proposal applied');
        edits.mark(PROPOSAL);
        model.setValue(next);
      }
    },
    saved: () => {
      if (model !== null) {
        setBaseline({ model, version: model.version() });
      }
    },
    reload: (next) => {
      if (model !== null) {
        model.reload(next);
        setBaseline({ model, version: model.version() });
        edits.reset();
      }
    },
    history: edits.state,
    go: edits.go,
  };
}
