import { TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/shared/lib/utils';
import type { NodeState } from '../lib/flow-graph';
import { STATE_LOOKS } from '../lib/flow-words';

export interface StateBadgeProps {
  readonly state: NodeState;
  /** How many times the step ran — said past one. */
  readonly visits?: number;
  readonly className?: string;
}

/** The state of a node in a run: its icon, its colour and its word — always the three (D-15). */
export function StateBadge({ state, visits = 0, className }: StateBadgeProps): React.JSX.Element {
  const { t } = useTranslation();
  const look = STATE_LOOKS[state];
  const Icon = look.icon;
  return (
    <span className={cn('flex items-center gap-1', look.tone.split(' ')[1], className)}>
      <Icon aria-hidden className="size-3.5" />
      {t(look.key)}
      {visits > 1 && <span>{t('workflowFlow.node.visits', { count: visits })}</span>}
    </span>
  );
}

/** How many errors of the validation a step has — said only when it has any. */
export function ErrorCount(props: {
  readonly count: number;
  readonly className?: string;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  return props.count === 0 ? null : (
    <span className={cn('flex items-center gap-1 text-destructive', props.className)}>
      <TriangleAlert aria-hidden className="size-3.5" />
      {t('workflowFlow.node.errors', { count: props.count })}
    </span>
  );
}
