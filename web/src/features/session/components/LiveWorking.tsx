import { useTranslation } from 'react-i18next';

import { toolLabelText } from '@/shared/lib/tool-label';
import type { LiveSession } from '../hooks/useLiveSession';
import { WorkingIndicator } from './conversation/WorkingIndicator';

/**
 * The line of a turn under way — on the session's own screen, and on one that shows a session it does
 * not drive, the workflow assistant: what the agent does now (the tool of its main conversation, by its label, or the verb of
 * the turn) and for how long — the same line the session's own screen ends its conversation with.
 */
export function LiveWorking({
  session,
  waiting = 0,
  questionsOnly = false,
  onGoToRequest,
}: {
  readonly session: LiveSession;
  /** How many questions wait on the person — the session's own screen has them; the assistant none. */
  readonly waiting?: number;
  readonly questionsOnly?: boolean;
  onGoToRequest?(): void;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  const running = session.tools.findLast(
    (tool) => tool.status === 'running' && tool.parentToolUseId === null,
  );
  return (
    <WorkingIndicator
      status={session.status}
      turnSince={session.turnSince}
      turn={`${session.sessionId ?? ''}:${String(session.turns.length)}`}
      // What the tool does, by its label — never the engine's name of it (plan 28, S-60).
      tool={running === undefined ? null : toolLabelText(running, t)}
      waiting={waiting}
      questionsOnly={questionsOnly}
      {...(onGoToRequest === undefined ? {} : { onGoToRequest })}
    />
  );
}
