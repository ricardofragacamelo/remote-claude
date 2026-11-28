import { RotateCcw, ScrollText, TriangleAlert } from 'lucide-react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { STATUS_BAR_ITEM } from '@/shared/components/StatusBarButton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { useBackendLogLevel } from '../hooks/useBackendLogLevel';
import { useLogCapabilities } from '../hooks/useLogCapabilities';
import { elevatedLevel } from '../lib/level-state';
import { LEVEL_KEYS } from '../lib/log-levels';

/**
 * The backend above `LOG_LEVEL`, in the status bar, for the operator only (plan 18, B-21, S-134,
 * D-06): the level has no deadline, so forgetting it would be a slow leak — the indicator stays for
 * as long as it is raised, and "back to configured" is one press away. Somebody who does not operate
 * never sees it: there is no level for them to know.
 */
export function BackendLevelStatusItem(): React.JSX.Element | null {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const elevated = elevatedLevel(useLogCapabilities().capabilities);
  const level = useBackendLogLevel();

  if (elevated === null) {
    return null;
  }

  const current = t(LEVEL_KEYS[elevated.current]);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={t('diagnostics.status.backendLevel', { level: current })}
          className={STATUS_BAR_ITEM}
        >
          <TriangleAlert className="size-3.5" aria-hidden />
          {current}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>
          {t('diagnostics.status.backendLevel', { level: current })}
        </DropdownMenuLabel>
        <DropdownMenuItem onSelect={level.revert}>
          <RotateCcw className="size-4" aria-hidden />
          {t('diagnostics.logs.revertLevel', { level: t(LEVEL_KEYS[elevated.configured]) })}
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => {
            void navigate({ to: '/diagnostics/logs' });
          }}
        >
          <ScrollText className="size-4" aria-hidden />
          {t('diagnostics.status.openLogs')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
