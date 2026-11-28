import { useTranslation } from 'react-i18next';

import { useAuth } from '@/features/auth';
import { usePendingDevices } from '../hooks/usePendingDevices';

/**
 * How many devices wait for approval, on the "Devices" entry of the global navigation (plan 17, B-22,
 * S-104) — read every minute, whatever screen is open. Nothing at zero, while loading or after a
 * failed read: a badge is decorative, never an error state of its own.
 *
 * The navigation draws before the sign-in too; the count is only read once somebody is signed in.
 */
export function DevicesNavBadge(): React.JSX.Element | null {
  const { isAuthenticated } = useAuth();

  return isAuthenticated ? <Count /> : null;
}

function Count(): React.JSX.Element | null {
  const { t } = useTranslation();
  const count = usePendingDevices().length;

  if (count === 0) {
    return null;
  }

  return (
    <span
      className="inline-flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-ui-xs text-destructive-foreground"
      aria-label={t('devices.badge.label', { count })}
    >
      {count}
    </span>
  );
}
