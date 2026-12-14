import { useMemo } from 'react';

import type { CodeEditorEngine, TextModel } from '@/features/editor';
import { workflowModel } from '../lib/workflow-models';

/**
 * The model of the text of a workflow (plan 36, B-10): one per engine and workflow, holding the text
 * the editor opened with — what the view shows and, from F2 on, the canvas edits.
 */
export function useWorkflowModel(
  engine: CodeEditorEngine | null,
  workflowId: string,
  source: string,
): TextModel | null {
  return useMemo(
    () => (engine === null ? null : workflowModel(engine, workflowId, source)),
    [engine, workflowId, source],
  );
}
