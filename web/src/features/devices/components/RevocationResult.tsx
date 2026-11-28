import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { IconButton } from '@/shared/components/IconButton';
import { LearnMore } from '@/shared/components/LearnMore';
import { cn } from '@/shared/lib/utils';
import { DEVICE_HELP } from '../lib/device-help';
import type { RevocationSummary } from '../lib/revocation-summary';

export interface RevocationResultProps {
  readonly summary: RevocationSummary;
  onDismiss(): void;
}

/**
 * What a revocation did, per item (plan 17, B-20, S-95, S-96): how many were revoked, and every one
 * that was not, by name, with the server's reason — never one error hiding the ones that passed.
 * Announced as an alert when something failed, as a status otherwise; it stays until dismissed.
 */
export function RevocationResult({ summary, onDismiss }: RevocationResultProps): React.JSX.Element {
  const { t } = useTranslation();
  const failed = summary.failed.length > 0;

  return (
    <div
      role={failed ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-2 rounded-lg border p-3 text-ui-sm',
        failed ? 'border-destructive' : 'border-border',
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="font-ui-strong">{t('devices.result.revoked', { count: summary.revoked })}</p>
        {failed && (
          <>
            <p className="font-ui-strong text-destructive">
              {t('devices.result.failed', { count: summary.failed.length })}
            </p>
            <ul aria-label={t('devices.result.failedList')} className="flex flex-col gap-0.5">
              {summary.failed.map((failure) => (
                <li key={failure.deviceId}>
                  {t('devices.result.failedItem', {
                    name: failure.name,
                    reason: t(failure.messageKey, failure.params),
                  })}
                </li>
              ))}
            </ul>
            <p>{t('devices.result.failedNext')}</p>
            <LearnMore section={DEVICE_HELP.revoke} topic={t('devices.help.revokeHeading')} />
          </>
        )}
      </div>
      <IconButton icon={X} label={t('devices.result.dismiss')} onClick={onDismiss} />
    </div>
  );
}
