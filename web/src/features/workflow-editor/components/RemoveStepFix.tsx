import { useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { DestructiveConfirmFooter } from '@/shared/components/DestructiveConfirmFooter';
import { DialogFrame } from '@/shared/components/DialogFrame';

/**
 * The correction that removes a step nobody reaches (plan 42, D-05, D-20) — asked first: the way out
 * takes the focus, so an Enter out of habit removes nothing.
 */
export function RemoveStepFix({
  step,
  onConfirm,
  onClose,
}: {
  readonly step: string;
  onConfirm(): void;
  onClose(): void;
}): React.JSX.Element {
  const keep = useRef<HTMLButtonElement>(null);
  const { t } = useTranslation();
  return (
    <DialogFrame
      open
      title={t('workflowEditor.problems.removeTitle', { step })}
      description={t('workflowEditor.problems.removeHelp')}
      onClose={onClose}
      footer={
        <DestructiveConfirmFooter
          keepRef={keep}
          pending={false}
          keepLabel={t('workflowEditor.problems.removeKeep')}
          confirmLabel={t('workflowEditor.problems.removeConfirm')}
          pendingLabel={t('workflowEditor.problems.removeConfirm')}
          onCancel={onClose}
          onConfirm={onConfirm}
        />
      }
    />
  );
}
