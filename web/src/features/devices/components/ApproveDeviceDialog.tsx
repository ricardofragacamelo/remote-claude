import { useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { useStepUp } from '@/features/auth';
import { Button } from '@/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { useApproveDevice } from '../hooks/useApproveDevice';
import type { ApprovalFailure } from '../hooks/useApproveDevice';
import { hardwareOf } from '../lib/device-labels';
import { agoOf, untilOf } from '../lib/device-time';
import type { Device } from '../types/device';

export interface ApproveDeviceDialogProps {
  readonly device: Device;
  readonly now: number;

  /** Where a fresh sign-in comes back to: this screen, with this dialog open again (S-140). */
  readonly returnTo: string;
  onClose(): void;
}

/**
 * The second step of approving a phone (plan 17, B-19; D-04, D-12): the verification code, large, to
 * compare with the phone's — said to be a way to recognise it, not a password —, what the device
 * will be able to do and for how long, and the facts that tell it apart.
 *
 * The initial focus is the title, never the button that approves: a stray Enter approves nothing
 * (S-91). A double click makes one request (S-93). A request that expired while the dialog was open
 * says so (S-92). An old sign-in is explained, with the way to sign in again — which comes back to
 * this same dialog, and never approves by itself (S-140).
 */
export function ApproveDeviceDialog({
  device,
  now,
  returnTo,
  onClose,
}: ApproveDeviceDialogProps): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const approval = useApproveDevice();
  const stepUp = useStepUp();
  const title = useRef<HTMLHeadingElement>(null);
  const codeId = useId();
  const failure = approval.failure;
  const expiresIn =
    device.pendingExpiresAt === null ? null : untilOf(device.pendingExpiresAt, now, i18n.language);

  const close = (): void => {
    approval.dismiss(device.id);
    onClose();
  };

  return (
    // `open` is always true: the search is the open state, so all Radix ever asks is to close it.
    <Dialog open onOpenChange={close}>
      <DialogContent
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          title.current?.focus();
        }}
        onInteractOutside={(event) => {
          event.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle ref={title} tabIndex={-1} className="outline-none focus-visible:ring-2">
            {t('devices.approve.title', { name: device.displayName })}
          </DialogTitle>
          <DialogDescription>
            {t('devices.approve.facts', {
              hardware: hardwareOf(device, t),
              ago: agoOf(device.registeredAt, now, i18n.language),
              in: expiresIn ?? t('devices.row.none'),
            })}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-1 rounded-lg border border-border p-4">
          <p id={codeId} className="text-ui-sm text-muted-foreground">
            {t('devices.approve.codeLabel')}
          </p>
          <p aria-labelledby={codeId} className="font-mono text-3xl tracking-widest">
            {device.verificationCode}
          </p>
          <p className="text-ui-sm">{t('devices.approve.check')}</p>
        </div>

        <p className="text-ui-sm text-muted-foreground">{t('devices.approve.notSecret')}</p>
        <p className="text-ui-sm">{t('devices.approve.canDo')}</p>
        <p className="text-ui-sm">{t('devices.approve.until')}</p>

        {failure !== null && <FailureMessage failure={failure} />}

        <DialogFooter>
          <Button variant="outline" onClick={close}>
            {t('devices.approve.cancel')}
          </Button>
          {failure?.kind === 'stepUp' ? (
            <Button
              onClick={() => {
                stepUp(failure.maxAgeSeconds, returnTo);
              }}
            >
              {t('devices.approve.signIn')}
            </Button>
          ) : (
            failure?.kind !== 'expired' && (
              <Button
                disabled={approval.inFlight}
                onClick={() => {
                  approval.approve(device.id, onClose);
                }}
              >
                {approval.inFlight ? t('devices.approve.approving') : t('devices.approve.confirm')}
              </Button>
            )
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Why the approval did not happen, in words, announced. */
function FailureMessage({ failure }: { readonly failure: ApprovalFailure }): React.JSX.Element {
  const { t } = useTranslation();

  if (failure.kind === 'expired') {
    return (
      <p role="alert" className="text-ui-sm text-destructive">
        {t('devices.approve.expired')}
      </p>
    );
  }

  if (failure.kind === 'stepUp') {
    return (
      <div role="alert" className="flex flex-col gap-1 rounded-lg border border-border p-3">
        <p className="text-ui font-ui-strong">{t('devices.approve.stepUpTitle')}</p>
        <p className="text-ui-sm">{t('devices.error.stepUpRequired')}</p>
        <p className="text-ui-sm">{t('devices.approve.stepUpReturn')}</p>
      </div>
    );
  }

  return (
    <p role="alert" className="text-ui-sm text-destructive">
      {t(failure.error.messageKey, failure.error.params)}
    </p>
  );
}
