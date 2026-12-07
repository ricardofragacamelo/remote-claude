import { Link } from '@tanstack/react-router';
import { Workflow } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useWorkflowRun } from '../hooks/useWorkflowRuns';

/**
 * "Opened by the workflow X" on a session a run opened (plan 32, B-39, S-206) — by the run the
 * session names, never by its title —, with the way to the run.
 */
export function WorkflowSessionBadge({ runId }: { readonly runId: string }): React.JSX.Element {
  const { t } = useTranslation();
  const run = useWorkflowRun(runId);
  const name = run.data?.workflow.name ?? null;

  return (
    <Link
      to="/workflows/runs/$runId"
      params={{ runId }}
      className="inline-flex items-center gap-1 text-ui-sm underline"
    >
      <Workflow className="size-3" aria-hidden />
      {name === null ? t('workflow.badge.unnamed') : t('workflow.badge.opened', { name })}
    </Link>
  );
}
