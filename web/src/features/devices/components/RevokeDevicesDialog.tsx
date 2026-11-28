import { useCallback } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import { DialogFrame } from '@/shared/components/DialogFrame';
import { DestructiveConfirmFooter } from '@/shared/components/DestructiveConfirmFooter';
import { useRevokeDevices } from '../hooks/useRevokeDevices';
import { onlyPending } from '../lib/revocation-summary';
import type { RevocationSummary } from '../lib/revocation-summary';
import type { Device } from '../types/device';

/** What the dialog says of each device it names, by its state — literals, for the orphan check. */
const FATE_KEYS: Readonly<Record<Device['status'], string>> = {
  pending: 'devices.revoke.fatePending',
  approved: 'devices.revoke.fateApproved',
  revoked: 'devices.revoke.fateApproved',
};

/** The consequences, in the order they are said — every one, always (plan 17, B-20). */
const CONSEQUENCE_KEYS = [
  'devices.revoke.connections',
  'devices.revoke.stopDeciding',
  'devices.revoke.signIn',
  'devices.revoke.irreversible',
  'devices.revoke.reinstall',
] as const;

export interface RevokeDevicesDialogProps {
  /** The devices asked about — `null` while nothing is asked. */
  readonly devices: readonly Device[] | null;
  onClose(): void;

  /** The batch ran: what happened to each device. The dialog is closed by whoever shows it. */
  onDone(summary: RevocationSummary): void;
}

/**
 * The one destructive question of the devices screen (plan 17, B-20, S-94, S-97): it names every
 * device, says what revoking does — the open connections close at once, they stop deciding — and what
 * it does **not** — it does not sign anybody out of the identity provider (02 · D-18) —, that there is
 * no undo, and that reinstalling the app comes back as a new device, waiting. Refusing a pending one
 * is the same revocation, and the dialog says "refuse" when that is all it does.
 *
 * The initial focus is the way out, and the destructive answer is never the default
 * (docs/architecture/web/03-ui-system.md#acessibilidade--não-é-opcional). A request refused whole
 * keeps the dialog open, saying why; nothing was revoked.
 */
export function RevokeDevicesDialog({
  devices,
  onClose,
  onDone,
}: RevokeDevicesDialogProps): React.JSX.Element {
  const { t } = useTranslation();
  const revocation = useRevokeDevices();
  const asked = devices ?? [];
  const refusing = onlyPending(asked);
  // The way out takes the focus as the question appears — never the destructive answer.
  const keep = useCallback((button: HTMLButtonElement | null) => {
    button?.focus();
  }, []);

  const close = (): void => {
    revocation.dismiss();
    onClose();
  };

  const confirm = async (): Promise<void> => {
    const summary = await revocation.revoke(asked);

    if (summary !== null) {
      onDone(summary);
    }
  };

  return (
    <DialogFrame
      open={asked.length > 0}
      onClose={close}
      title={titleOf(asked, refusing, t)}
      description={t(refusing ? 'devices.revoke.descriptionRefuse' : 'devices.revoke.description')}
      footer={
        <DestructiveConfirmFooter
          keepRef={keep}
          pending={revocation.inFlight}
          keepLabel={t('devices.revoke.keep')}
          confirmLabel={t(refusing ? 'devices.revoke.confirmRefuse' : 'devices.revoke.confirm')}
          pendingLabel={t('devices.revoke.pending')}
          onCancel={close}
          onConfirm={confirm}
        />
      }
    >
      <ul aria-label={t('devices.revoke.list')} className="flex flex-col gap-1 text-ui">
        {asked.map((device) => (
          <li key={device.id}>
            {t('devices.revoke.item', {
              name: device.displayName,
              fate: t(FATE_KEYS[device.status]),
            })}
          </li>
        ))}
      </ul>
      <ul className="flex list-disc flex-col gap-1 pl-5 text-ui-sm">
        {CONSEQUENCE_KEYS.map((key) => (
          <li key={key}>{t(key)}</li>
        ))}
      </ul>
      {revocation.error !== null && (
        <p role="alert" className="text-ui-sm text-destructive">
          {t(revocation.error.messageKey, revocation.error.params)}
        </p>
      )}
    </DialogFrame>
  );
}

/** The question: one device by name, or how many. */
function titleOf(devices: readonly Device[], refusing: boolean, t: TFunction): string {
  const [only] = devices;

  if (devices.length === 1 && only !== undefined) {
    return t(refusing ? 'devices.revoke.titleRefuseOne' : 'devices.revoke.titleOne', {
      name: only.displayName,
    });
  }

  return t(refusing ? 'devices.revoke.titleRefuseMany' : 'devices.revoke.titleMany', {
    count: devices.length,
  });
}
