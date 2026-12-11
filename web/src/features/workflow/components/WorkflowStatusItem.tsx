import { useNavigate } from '@tanstack/react-router';
import { Workflow } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { WorkflowRunSummary } from '@remote-claude/contracts';

import { StatusBarButton } from '@/shared/components/StatusBarButton';
import { useActiveRuns, useWorkflowRun } from '../hooks/useWorkflowRuns';
import { batchesOf, progressOf } from '../lib/batches';

/**
 * "A workflow is running" in the status bar (plan 32, B-39, S-207; plan 34, S-187): how many runs are
 * in the engine's hands and how far the newest one went — its batches done of all, or the step it is
 * at —, live, and nothing once the last one ended. A click opens the runs.
 */
export function WorkflowStatusItem(): React.JSX.Element | null {
  const active = useActiveRuns();
  const [newest] = active;
  return newest === undefined ? null : <ActiveRuns count={active.length} newest={newest} />;
}

function ActiveRuns({
  count,
  newest,
}: {
  readonly count: number;
  readonly newest: WorkflowRunSummary;
}): React.JSX.Element {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const run = useWorkflowRun(newest.id);
  const progress = progressOf(run.data === undefined ? [] : batchesOf(run.data));
  return (
    <StatusBarButton
      icon={Workflow}
      label={t('workflow.status.label', { count, name: newest.workflowName })}
      onClick={() => {
        void navigate({ to: '/workflows/runs' });
      }}
    >
      {progress.total > 0
        ? t('workflow.status.batches', { count, done: progress.done, total: progress.total })
        : t('workflow.status.short', { count, step: newest.position?.step ?? '' })}
    </StatusBarButton>
  );
}
