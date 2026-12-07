import { useQuery } from '@tanstack/react-query';

import type { AppError } from '@/shared/api/errors';
import { fetchLiveSessions } from '../services/sessions-view.service';
import type { LiveSessionSummary } from '../types/sessions-view';
import { folderSessionKeys } from './useFolderSessions';

/**
 * The run of a workflow that opened [sessionId] of [folder] — `null` for one a person opened, or
 * while unknown (plan 32, B-39, S-206). Read with the live sessions of the folder, by the run the
 * session names, never by its title.
 */
export function useSessionRun(folder: string, sessionId: string): string | null {
  const live = useQuery<readonly LiveSessionSummary[], AppError>({
    queryKey: folderSessionKeys.live(folder),
    queryFn: () => fetchLiveSessions(folder),
  });
  return live.data?.find((session) => session.sessionId === sessionId)?.workflowRunId ?? null;
}
