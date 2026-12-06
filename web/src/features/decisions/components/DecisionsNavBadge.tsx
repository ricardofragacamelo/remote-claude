import { useTranslation } from 'react-i18next';

import { useAuth } from '@/features/auth';
import { CountBadge } from '@/shared/components/CountBadge';
import { useDecisionCount } from '../hooks/useDecisionInbox';

/**
 * How many decisions wait, on the entry of the navigation (D-17) — live while the web is open, by the
 * follow of the box, and read again on focus. Nothing at zero, while loading or after a failed read:
 * a badge is decorative, never an error state of its own.
 */
export function DecisionsNavBadge(): React.JSX.Element | null {
  const signedIn = useAuth().isAuthenticated;

  return signedIn ? <Waiting /> : null;
}

/** The count itself, read only once somebody is signed in. */
function Waiting(): React.JSX.Element | null {
  const waiting = useDecisionCount();
  const { t } = useTranslation();

  return (
    <CountBadge
      count={waiting}
      label={t('decisions.screen.badge', { count: waiting })}
      tone="primary"
    />
  );
}
