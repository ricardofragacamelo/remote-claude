import { Bug } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/features/auth';
import { useBrowserDebug } from '../hooks/useBrowserDebug';
import { useLogCapabilities } from '../hooks/useLogCapabilities';
import { elevatedLevel } from '../lib/level-state';

/**
 * A mark on "Logs and diagnostics" in the navigation while a level is raised — the backend's, for an
 * operator, or this browser's (plan 18, B-21, S-134): the navigation is on every screen, the status
 * bar only in the workbench. Nothing otherwise, and nothing before the sign-in.
 */
export function DiagnosticsNavBadge(): React.JSX.Element | null {
  const { isAuthenticated } = useAuth();

  return isAuthenticated ? <Mark /> : null;
}

function Mark(): React.JSX.Element | null {
  const { t } = useTranslation();
  const backend = elevatedLevel(useLogCapabilities().capabilities) !== null;
  const browser = useBrowserDebug().until !== null;

  if (!backend && !browser) {
    return null;
  }

  return (
    <span
      role="img"
      aria-label={
        backend ? t('diagnostics.status.badgeBackend') : t('diagnostics.status.badgeBrowser')
      }
      className="inline-flex size-4 items-center justify-center rounded-full bg-warning text-background"
    >
      <Bug className="size-3" aria-hidden />
    </span>
  );
}
