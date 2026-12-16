import { useTranslation } from 'react-i18next';

import { cn } from '@/shared/lib/utils';
import type { WorkflowState } from '../lib/workflow-state';

/** The words of each state — named in full so the i18n check sees each key. */
const STATES: Readonly<Record<WorkflowState, string>> = {
  active: 'workflow.state.active',
  pending: 'workflow.state.pending',
  inactive: 'workflow.state.inactive',
  invalid: 'workflow.state.invalid',
};

/** The tone of each state — never the only way to tell them apart: the word is there too. */
const TONES: Readonly<Record<WorkflowState, string>> = {
  active: 'bg-success/15 text-success',
  pending: 'bg-warning/15 text-warning',
  inactive: 'border border-border bg-muted text-muted-foreground',
  invalid: 'bg-destructive/15 text-destructive',
};

/** What a workflow is now, as a small chip (plan 32, S-188, D-85). */
export function WorkflowStateChip({ state }: { readonly state: WorkflowState }): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <span
      data-state={state}
      className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-ui-xs', TONES[state])}
    >
      {t(STATES[state])}
    </span>
  );
}
