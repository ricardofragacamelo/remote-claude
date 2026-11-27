import { useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { DialogFrame } from '@/shared/components/DialogFrame';
import { Button } from '@/shared/components/ui/button';
import { useStepUp } from '../hooks/useStepUp';

export interface StepUpDialogProps {
  readonly maxAgeSeconds: number;

  /** How many terminals this tab has open — they survive the trip only within their grace period. */
  readonly terminalsOpen: number;
  onCancel(): void;
}

/**
 * Why a fresh sign-in is asked for, and the way to give it (plan 12, B-20, S-151): a shell is the
 * whole account that runs the backend, so it needs the credential typed recently — not a token
 * renewed in the background. Signing in leaves this page for the provider; coming back, the terminal
 * does **not** open by itself, and the terminals already open survive only if the trip fits their
 * grace period — said here, before the page goes.
 */
export function StepUpDialog({
  maxAgeSeconds,
  terminalsOpen,
  onCancel,
}: StepUpDialogProps): React.JSX.Element {
  const { t } = useTranslation();
  const stepUp = useStepUp();
  const keep = useRef<HTMLButtonElement>(null);

  return (
    <DialogFrame
      open
      onClose={onCancel}
      title={t('terminal.stepUp.title')}
      description={t('terminal.stepUp.description', {
        minutes: Math.max(1, Math.round(maxAgeSeconds / 60)),
      })}
      footer={
        <>
          <Button ref={keep} variant="outline" onClick={onCancel}>
            {t('terminal.stepUp.cancel')}
          </Button>
          <Button
            onClick={() => {
              stepUp(maxAgeSeconds);
            }}
          >
            {t('terminal.stepUp.signIn')}
          </Button>
        </>
      }
    >
      <p className="text-ui">{t('terminal.stepUp.noAutoOpen')}</p>
      {terminalsOpen > 0 && (
        <p role="alert" className="text-ui">
          {t('terminal.stepUp.grace', { count: terminalsOpen })}
        </p>
      )}
    </DialogFrame>
  );
}
