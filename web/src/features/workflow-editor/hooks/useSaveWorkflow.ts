import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { WorkflowDetailPayload } from '@remote-claude/contracts';

import { AppError } from '@/shared/api/errors';
import { logger } from '@/shared/logging/logger';
import {
  createWorkflowFromText,
  fetchWorkflowVersion,
  saveWorkflowText,
} from '../services/workflow-editor.service';
import { editorKeys } from './useEditedWorkflow';

/** Where a save is: nothing asked, in flight, nothing to save, refused for a newer version, gone. */
export type SaveState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'saving' }
  | { readonly kind: 'unchanged' }
  | { readonly kind: 'saved'; readonly version: number }
  | {
      readonly kind: 'conflict';
      /** The version saved after the one read, and its text — what the diff shows (D-11, D-18). */
      readonly current: number;
      readonly saved: string;
    }
  | { readonly kind: 'gone' }
  | { readonly kind: 'failed'; readonly error: AppError };

/** What the editor saves with, and what it is told. */
export interface SaveControl {
  readonly state: SaveState;
  /** The version the text on the editor was read at — `If-Match` names it. */
  readonly base: number;
  /** Saves [text] as the next version; `false` when it was not saved. */
  save(text: string, dirty: boolean): Promise<WorkflowDetailPayload | null>;
  /** "Save mine over it" (D-11): the next version, after the one saved elsewhere. */
  overwrite(text: string): Promise<WorkflowDetailPayload | null>;
  /** "Discard mine and open the saved one" (D-11): the editor goes on from [version]. */
  adopt(version: number): void;
  /** "Copy mine to a new workflow" (D-11, S-90): its id. */
  copy(text: string): Promise<string | null>;
  dismiss(): void;
}

function asError(error: unknown): AppError {
  return error instanceof AppError
    ? error
    : new AppError('INTERNAL', 'common.error.unexpected', 'unknown');
}

/**
 * Saving the text of the editor (plan 36, B-18): `PUT` with `If-Match` of the version read — the
 * answer is the next version, inactive, and the editor is clean again (S-84); nothing dirty is
 * nothing saved (S-85). `412 WORKFLOW_CHANGED` reads the text saved after it for the diff and offers
 * the three ways out of D-11; `404` offers to copy the text to a new workflow (S-90). Logged without
 * the text.
 */
export function useSaveWorkflow(workflowId: string, opened: number): SaveControl {
  const client = useQueryClient();
  const [base, setBase] = useState(opened);
  const [state, setState] = useState<SaveState>({ kind: 'idle' });

  const put = useCallback(
    async (text: string, over: number): Promise<WorkflowDetailPayload | null> => {
      setState({ kind: 'saving' });
      logger.debug({ op: 'workflowEditor.save', workflowId, over, bytes: text.length }, 'saving');
      try {
        const saved = await saveWorkflowText(workflowId, text, over);
        const version = saved.latest.head.number;
        client.setQueryData(editorKeys.workflow(workflowId), saved);
        setBase(version);
        setState({ kind: 'saved', version });
        return saved;
      } catch (error) {
        const failure = asError(error);
        if (failure.code === 'WORKFLOW_CHANGED') {
          const current = Number(failure.params['currentVersion']);
          const other = await fetchWorkflowVersion(workflowId, current);
          setState({ kind: 'conflict', current, saved: other.source });
        } else if (failure.code === 'WORKFLOW_NOT_FOUND') {
          setState({ kind: 'gone' });
        } else {
          setState({ kind: 'failed', error: failure });
        }
        return null;
      }
    },
    [client, workflowId],
  );

  return {
    state,
    base,
    save: (text, dirty) => {
      if (!dirty) {
        setState({ kind: 'unchanged' });
        return Promise.resolve(null);
      }
      return put(text, base);
    },
    overwrite: (text) => put(text, state.kind === 'conflict' ? state.current : base),
    adopt: (version) => {
      setBase(version);
      setState({ kind: 'idle' });
      void client.invalidateQueries({ queryKey: editorKeys.workflow(workflowId) });
    },
    copy: async (text) => {
      try {
        const created = await createWorkflowFromText(text);
        setState({ kind: 'idle' });
        return created.id;
      } catch (error) {
        setState({ kind: 'failed', error: asError(error) });
        return null;
      }
    },
    dismiss: () => {
      setState({ kind: 'idle' });
    },
  };
}
