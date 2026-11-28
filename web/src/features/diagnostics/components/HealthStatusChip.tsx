import { CircleAlert, CircleCheck, CircleHelp, CircleMinus, CircleX, Timer } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/shared/lib/utils';
import { STATUS_KEYS } from '../lib/health-items';
import type { HealthItemStatus } from '../types/health';

/** Each status: its icon, and the theme's role for it — never the colour alone (the word is there). */
const LOOK: Readonly<Record<HealthItemStatus, readonly [LucideIcon, string]>> = {
  ok: [CircleCheck, 'border-success/40 bg-success/10'],
  warn: [CircleAlert, 'border-warning/40 bg-warning/10'],
  fail: [CircleX, 'border-destructive/40 bg-destructive/10'],
  timeout: [Timer, 'border-destructive/40 bg-destructive/10'],
  skipped: [CircleMinus, 'border-border bg-muted'],
  unknown: [CircleHelp, 'border-border bg-muted'],
};

/** The state of a check, as a chip: an icon and the word, in the role of the theme for it. */
export function HealthStatusChip({
  status,
}: {
  readonly status: HealthItemStatus;
}): React.JSX.Element {
  const { t } = useTranslation();
  const [Icon, tone] = LOOK[status];

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-sm border px-1.5 text-ui-xs text-foreground',
        tone,
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {t(STATUS_KEYS[status])}
    </span>
  );
}
