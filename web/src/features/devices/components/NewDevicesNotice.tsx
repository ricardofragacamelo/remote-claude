import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/components/ui/button';

export interface NewDevicesNoticeProps {
  /** How many devices arrived since the list was last put in order. */
  readonly count: number;
  onSettle(): void;
}

/**
 * "New devices: 1" (plan 17, B-22, S-102): a device registered while the list is read comes in at the
 * end, never above a row under the cursor — and this says so, with the way to put the list in order
 * when the person is ready.
 */
export function NewDevicesNotice({
  count,
  onSettle,
}: NewDevicesNoticeProps): React.JSX.Element | null {
  const { t } = useTranslation();

  return count === 0 ? null : (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-accent/40 p-2 text-ui-sm"
    >
      <p>{t('devices.live.arrived', { count })}</p>
      <Button variant="outline" onClick={onSettle}>
        {t('devices.live.settle')}
      </Button>
    </div>
  );
}
