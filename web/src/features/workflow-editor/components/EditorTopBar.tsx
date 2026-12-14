import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { WorkflowDetailPayload } from '@remote-claude/contracts';

import { Button } from '@/shared/components/ui/button';

export interface EditorTopBarProps {
  readonly workflow: WorkflowDetailPayload;
  onBack(): void;
  /** What the buttons do — absent while the phase that brings them is not here (F3). */
  onTest?(): void;
  onSave?(): void;
  onSaveAndActivate?(): void;
  /** Why "Save and activate" is off — translated; `null` when it is on. */
  readonly activateBlocked?: string | null;
  readonly busy?: boolean;
}

/** The state of activation a workflow shows in the editor. */
function activationKey(workflow: WorkflowDetailPayload): string {
  if (workflow.active === null) {
    return 'workflowEditor.top.inactive';
  }
  return workflow.active.version === workflow.latest.head.number
    ? 'workflowEditor.top.active'
    : 'workflowEditor.top.pending';
}

/**
 * The bar on top of the editor (plan 36, B-08; proposal §16.1): the name, the version, the state of
 * activation, and "Test", "Save" and "Save and activate".
 */
export function EditorTopBar(props: EditorTopBarProps): React.JSX.Element {
  const { t } = useTranslation();
  const { workflow } = props;
  return (
    <header className="flex flex-wrap items-center gap-3 border-b px-3 py-2">
      <Button variant="outline" aria-label={t('workflowEditor.top.back')} onClick={props.onBack}>
        <ArrowLeft aria-hidden className="size-4" />
      </Button>
      <h1 className="truncate text-ui font-ui-strong">{workflow.name}</h1>
      <span className="text-ui-sm text-muted-foreground">
        {t('workflowEditor.top.version', {
          number: workflow.latest.head.number,
        })}
      </span>
      <span className="rounded border px-1.5 text-ui-sm">{t(activationKey(workflow))}</span>
      <div className="ml-auto flex items-center gap-2">
        <Button
          variant="outline"
          disabled={props.onTest === undefined || props.busy === true}
          onClick={props.onTest}
        >
          {t('workflowEditor.top.test')}
        </Button>
        <Button
          variant="outline"
          disabled={props.onSave === undefined || props.busy === true}
          onClick={props.onSave}
        >
          {t('workflowEditor.top.save')}
        </Button>
        <Button
          disabled={
            props.onSaveAndActivate === undefined ||
            props.busy === true ||
            (props.activateBlocked ?? null) !== null
          }
          title={props.activateBlocked ?? undefined}
          onClick={props.onSaveAndActivate}
        >
          {t('workflowEditor.top.saveAndActivate')}
        </Button>
      </div>
    </header>
  );
}
