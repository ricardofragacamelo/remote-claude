import { useCallback } from 'react';
import { useNavigate, useParams } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { saveByLink } from '@/features/explorer';
import { workbenchLocation } from './workbench-location';
import { RunPanel, RunsScreen, WorkflowsScreen } from '@/features/workflow';
import { ScreenFrame } from '@/shared/components/ScreenFrame';

/** Opens one run's panel. */
function useRunOpener(): (runId: string) => void {
  const navigate = useNavigate();
  return useCallback(
    (runId: string) => {
      void navigate({ to: '/workflows/runs/$runId', params: { runId } });
    },
    [navigate],
  );
}

/**
 * `/workflows` — the workflows of the user (plan 32, B-36): a screen of its own, beside the decision
 * box; its help says what each state means, what a review shows and what never leaves the backend.
 */
export function WorkflowsRoute(): React.JSX.Element {
  const { t } = useTranslation();
  const onOpenRun = useRunOpener();
  return (
    <ScreenFrame
      title={t('workflow.screen.title')}
      purpose={t('workflow.screen.purpose')}
      help="workflow.help"
    >
      <WorkflowsScreen onSave={saveByLink} onOpenRun={onOpenRun} />
    </ScreenFrame>
  );
}

/** `/workflows/runs` — the runs, live (plan 32, B-37). */
export function RunsRoute(): React.JSX.Element {
  const onOpenRun = useRunOpener();
  const { t } = useTranslation();
  return (
    <ScreenFrame
      title={t('workflow.runsScreen.title')}
      purpose={t('workflow.runsScreen.purpose')}
      help="workflow.runsHelp"
    >
      <RunsScreen onOpenRun={onOpenRun} />
    </ScreenFrame>
  );
}

/** `/workflows/runs/$runId` — one run, its panel (plan 32, B-38); "Watch" opens its session. */
export function RunRoute(): React.JSX.Element {
  const { t } = useTranslation();
  const { runId } = useParams({ from: '/_frame/workflows/runs/$runId' });
  const navigate = useNavigate();
  return (
    <ScreenFrame
      title={t('workflow.panel.title')}
      purpose={t('workflow.panel.purpose')}
      help="workflow.runsHelp"
    >
      <RunPanel
        runId={runId}
        onWatchSession={(session) => {
          void navigate({
            to: '/workbench',
            search: { folder: session.folder, session: session.id },
          });
        }}
        onOpenConversation={(conversation) => {
          // Read-only, in the history of its folder (plan 33, B-17).
          void navigate({
            href: workbenchLocation({ folder: conversation.folder, conversation: conversation.id }),
          });
        }}
      />
    </ScreenFrame>
  );
}
