import { useRetainedSession } from '@/shared/hooks/useRetainedSession';
import { intoQueue } from '../services/permission-attachment';

/**
 * Holds the questions of a session arriving into its queue while the caller is up — the screen of
 * the session, and the folder tab it lives in when that tab is not on screen
 * ([06 · D-11](../../../../../docs/plans/06-workbench/decisions.md#d-11--o-que-uma-aba-inativa-mantém-vivo-e-o-teto-de-abas)).
 */
export function usePermissionAttachment(sessionId: string | null): void {
  useRetainedSession('permission', sessionId, intoQueue);
}
