import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowGraph } from '@remote-claude/contracts';

import type { CodeEditorEngine, TemplateSuggestion } from '@/features/editor';
import { logger } from '@/shared/logging/logger';
import { productText } from '../lib/scope-options';
import { stepAtLine } from '../lib/step-reading';
import { fetchDataScope } from '../services/workflow-editor.service';

/** The end of the path of the models of the workflow editor — what the completion is for. */
const WORKFLOW_SUFFIX = '.workflow.yaml';

/**
 * The completion of templates in the text of a workflow (plan 42, B-10, D-10): inside `{{ … }}`, what
 * the step of the cursor may read — the backend's scope of it —, with its type and what it is; outside
 * every step, only the inputs (S-68). Outside a template the completion of always goes on (S-67).
 */
export function useTemplateCompletion(engine: CodeEditorEngine | null, graph: WorkflowGraph): void {
  const { t } = useTranslation();
  const latest = useRef(graph);
  useEffect(() => {
    latest.current = graph;
  });
  useEffect(() => {
    if (engine?.completeTemplates === undefined) {
      return undefined;
    }
    engine.completeTemplates(WORKFLOW_SUFFIX, async (text, line) => {
      const step = stepAtLine(latest.current, line);
      try {
        const scope = await fetchDataScope(text, step, new AbortController().signal);
        return scope.items.map((item): TemplateSuggestion => ({
          label: item.expression,
          detail: item.type,
          documentation: item.description ?? productText(item.messageKey, t),
        }));
      } catch (error) {
        logger.debug(
          { op: 'workflowEditor.templateCompletion', step, err: String(error) },
          'nothing to complete the template with',
        );
        return [];
      }
    });
    return () => {
      engine.completeTemplates?.(WORKFLOW_SUFFIX, null);
    };
  }, [engine, t]);
}
