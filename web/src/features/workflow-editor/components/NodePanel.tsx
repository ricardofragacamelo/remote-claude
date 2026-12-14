import { useTranslation } from 'react-i18next';
import type { WorkflowAction, WorkflowGraphNode } from '@remote-claude/contracts';

import { KIND_LOOKS, nodeName } from '@/features/workflow-flow';
import { catalogText } from '../lib/catalog-text';

export interface NodePanelProps {
  readonly node: WorkflowGraphNode | null;
  readonly action: WorkflowAction | null;
}

/**
 * What the chosen node is (plan 36, B-08): its name, its kind, its action and what that does, the
 * lines it takes in the text and its errors. The form that edits it comes in F3.
 */
export function NodePanel({ node, action }: NodePanelProps): React.JSX.Element {
  const { t } = useTranslation();
  if (node === null) {
    return <p className="p-3 text-ui-sm text-muted-foreground">{t('workflowEditor.node.none')}</p>;
  }
  const kindWord = t(KIND_LOOKS[node.kind].key);
  return (
    <section
      aria-label={t('workflowEditor.node.title')}
      className="flex flex-col gap-2 p-3 text-ui-sm"
    >
      <h2 className="font-ui-strong">
        {t('workflowEditor.node.heading', { name: nodeName(node, kindWord), kind: kindWord })}
      </h2>
      {action !== null && (
        <p>
          {t('workflowEditor.node.action', {
            label: catalogText(t, action.labelKey),
            help: catalogText(t, action.helpKey),
          })}
        </p>
      )}
      {node.lines !== null && (
        <p className="text-muted-foreground">
          {t('workflowEditor.node.lines', { start: node.lines.start, end: node.lines.end })}
        </p>
      )}
      {node.errors.length > 0 && (
        <ul
          aria-label={t('workflowEditor.node.errors')}
          className="list-disc pl-5 text-destructive"
        >
          {node.errors.map((error) => (
            <li key={`${error.path}:${error.messageKey}`}>{t(error.messageKey, error.params)}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
