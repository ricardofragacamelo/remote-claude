import { useNavigate } from '@tanstack/react-router';
import { Workflow } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { StatusBarButton } from '@/shared/components/StatusBarButton';
import { useActiveRuns } from '../hooks/useWorkflowRuns';

/**
 * "A workflow is running" in the status bar (plan 32, B-39, S-207): how many runs are in the
 * engine's hands and the steps the newest one has done, live — and nothing once the last one ended.
 * A click opens the runs.
 */
export function WorkflowStatusItem(): React.JSX.Element | null {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const active = useActiveRuns();

  const [newest] = active;
  if (newest === undefined) {
    return null;
  }
  return (
    <StatusBarButton
      icon={Workflow}
      label={t('workflow.status.label', { count: active.length, name: newest.workflowName })}
      onClick={() => {
        void navigate({ to: '/workflows/runs' });
      }}
    >
      {t('workflow.status.short', { count: active.length, step: newest.position?.step ?? '' })}
    </StatusBarButton>
  );
}
