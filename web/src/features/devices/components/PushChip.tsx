import { BellOff, BellRing, TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/shared/lib/utils';
import { PUSH_KEYS } from '../lib/device-labels';
import type { PushDiagnosis } from '../lib/device-view';

/**
 * Whether a notification would arrive, as a chip — one of the six cases of the diagnosis (plan 17,
 * B-17, B-18). The detail says why, and what to do.
 */
export function PushChip({ diagnosis }: { readonly diagnosis: PushDiagnosis }): React.JSX.Element {
  const { t } = useTranslation();
  const ready = diagnosis === 'ready';
  const Icon = ready ? BellRing : diagnosis === 'noToken' ? BellOff : TriangleAlert;

  return (
    <span
      className={cn(
        'inline-flex items-start gap-1 rounded-lg px-2 py-0.5 text-ui-xs',
        ready ? 'bg-success/15 text-success' : 'bg-warning/15',
      )}
    >
      <Icon className="mt-0.5 size-3 shrink-0" aria-hidden />
      {t(PUSH_KEYS[diagnosis])}
    </span>
  );
}
