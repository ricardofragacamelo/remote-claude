import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowAction } from '@remote-claude/contracts';

import type { CodeEditorEngine } from '@/features/editor';
import { logger } from '@/shared/logging/logger';
import { WORKFLOW_MODEL_MATCH, catalogSchema } from '../lib/catalog-schema';

/**
 * The completion and the help of the text of a workflow (plan 36, B-14; D-04): the editor of the
 * desktop completes `action:` with the actions of the catalogue, suggests the required fields of the
 * one chosen and explains a field under the mouse, in the person's language — by the schema built
 * from the catalogue, for the models of the workflow editor only. The simplified mode completes
 * nothing; the markers are the backend's either way.
 */
export function useWorkflowText(
  engine: CodeEditorEngine | null,
  actions: readonly WorkflowAction[] | null,
): void {
  const { t } = useTranslation();
  useEffect(() => {
    if (engine?.describeYaml === undefined || actions === null) {
      return;
    }
    engine.describeYaml(WORKFLOW_MODEL_MATCH, catalogSchema(actions, t)).catch((error: unknown) => {
      logger.warn(
        { op: 'workflowEditor.completion', outcome: 'failed', err: String(error) },
        'the completion of the text did not load',
      );
    });
  }, [engine, actions, t]);
}
