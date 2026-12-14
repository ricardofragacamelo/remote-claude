import { useBlocker } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/components/ui/button';
import { DialogFrame } from '@/shared/components/DialogFrame';

export interface LeaveGuardProps {
  readonly dirty: boolean;
  /** Saves the text; `true` when it was saved and the editor may go. */
  onSave(): Promise<boolean>;
}

/**
 * Leaving the editor with a change not saved asks first — save, discard, stay (plan 36, S-33); with
 * nothing changed it goes without asking. Inside the router only: the screen of the editor mounts it.
 */
export function LeaveGuard({ dirty, onSave }: LeaveGuardProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const blocker = useBlocker({
    shouldBlockFn: () => dirty,
    withResolver: true,
    enableBeforeUnload: dirty,
  });
  if (blocker.status !== 'blocked') {
    return null;
  }
  return (
    <DialogFrame
      open
      onClose={blocker.reset}
      title={t('workflowEditor.leave.title')}
      description={t('workflowEditor.leave.description')}
      footer={
        <>
          <Button variant="outline" onClick={blocker.reset}>
            {t('workflowEditor.leave.stay')}
          </Button>
          <Button variant="outline" onClick={blocker.proceed}>
            {t('workflowEditor.leave.discard')}
          </Button>
          <Button
            onClick={() => {
              void onSave().then((saved) => {
                if (saved) {
                  blocker.proceed();
                } else {
                  blocker.reset();
                }
              });
            }}
          >
            {t('workflowEditor.leave.save')}
          </Button>
        </>
      }
    />
  );
}
