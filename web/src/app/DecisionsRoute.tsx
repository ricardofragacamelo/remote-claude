import { useCallback } from 'react';
import { useNavigate, useParams } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { DecisionLink, DecisionsScreen } from '@/features/decisions';
import type { SessionOpener } from '@/features/decisions';
import { workflowHelpExtras } from '@/features/workflow';
import { ScreenFrame } from '@/shared/components/ScreenFrame';

/** Opens a live session in the panel of its folder — the evidence of a decision (plan 31, B-14). */
function useSessionOpener(): SessionOpener {
  const navigate = useNavigate();

  return useCallback(
    ({ folder, sessionId }) => {
      void navigate({ to: '/workbench', search: { folder, session: sessionId } });
    },
    [navigate],
  );
}

/**
 * `/decisions` — the decision box (plan 31, B-13, D-17): everything waiting for the person, from every
 * session, in one list. A screen of its own, beside the trail and the rules; its help says what
 * appears here and where it comes from.
 */
export function DecisionsRoute(): React.JSX.Element {
  const { t } = useTranslation();
  const onOpenSession = useSessionOpener();

  return (
    <ScreenFrame
      title={t('decisions.screen.title')}
      purpose={t('decisions.screen.purpose')}
      help="decisions.help"
      extra={workflowHelpExtras(t)}
    >
      <DecisionsScreen onOpenSession={onOpenSession} />
    </ScreenFrame>
  );
}

/** `/decisions/:id` — one decision, by a link: a push, a notification, the trail (B-15). */
export function DecisionRoute(): React.JSX.Element {
  const { t } = useTranslation();
  const { decisionId } = useParams({ from: '/_frame/decisions/$decisionId' });
  const onOpenSession = useSessionOpener();

  return (
    <ScreenFrame
      title={t('decisions.screen.title')}
      purpose={t('decisions.screen.purpose')}
      help="decisions.help"
      extra={workflowHelpExtras(t)}
    >
      <DecisionLink decisionId={decisionId} onOpenSession={onOpenSession} />
    </ScreenFrame>
  );
}
