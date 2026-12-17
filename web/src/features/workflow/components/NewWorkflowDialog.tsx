import { useTranslation } from 'react-i18next';
import { useState } from 'react';

import { DialogFrame } from '@/shared/components/DialogFrame';
import { Button } from '@/shared/components/ui/button';
import { useCreateWorkflow } from '../hooks/useWorkflows';
import { NAME_MAX, starterWorkflow } from '../lib/starter';
import { ErrorLine } from './ErrorLine';

export interface NewWorkflowDialogProps {
  /** Opens the editor of the workflow just made. */
  onCreated(workflowId: string): void;
  /** Goes to the import, on its paste tab — the text written elsewhere. */
  onPaste(): void;
  onClose(): void;
}

/**
 * "New workflow" (plan 36, D-50): a name, and the workflow is made with one step and opened in the
 * editor — where the canvas, the palette and the text take it from there. A text written elsewhere
 * still goes in by "Paste a text", the import of plan 32 (D-33). A refusal keeps the name typed.
 */
export function NewWorkflowDialog({
  onCreated,
  onPaste,
  onClose,
}: NewWorkflowDialogProps): React.JSX.Element {
  const { t } = useTranslation();
  const create = useCreateWorkflow();
  const [name, setName] = useState(() => t('workflow.create.defaultName'));
  const trimmed = name.trim();
  // The field stops at the format's longest name; only an empty one is left to refuse.
  const usable = trimmed !== '';
  const submit = (): void => {
    create.mutate(starterWorkflow(trimmed, t('workflow.create.starter')), {
      onSuccess: (created) => onCreated(created.id),
    });
  };

  return (
    <DialogFrame
      open
      onClose={onClose}
      title={t('workflow.create.title')}
      description={t('workflow.create.description')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('workflow.create.cancel')}
          </Button>
          <Button variant="outline" onClick={onPaste}>
            {t('workflow.create.paste')}
          </Button>
          <Button disabled={!usable || create.isPending} onClick={submit}>
            {t('workflow.create.confirm')}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (usable && !create.isPending) {
            submit();
          }
        }}
      >
        <label className="flex flex-col gap-1 text-ui-sm">
          {t('workflow.create.name')}
          <input
            className="rounded border border-border p-1"
            value={name}
            maxLength={NAME_MAX}
            required
            onChange={(event) => setName(event.target.value)}
          />
        </label>
      </form>
      <ErrorLine error={create.error} />
    </DialogFrame>
  );
}
