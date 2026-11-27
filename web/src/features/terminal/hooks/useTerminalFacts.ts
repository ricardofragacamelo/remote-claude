import { useQuery } from '@tanstack/react-query';
import { skipToken } from '@tanstack/react-query';

import { useWorkbenchTarget } from '@/features/workbench';
import type { AppError } from '@/shared/api/errors';
import { fetchTerminals } from '../services/terminal.service';
import type { TerminalListing } from '../types/terminal';

/** What Settings › Terminal says of the server (plan 12, B-21, S-156). */
export interface TerminalFacts {
  /** The folder the facts were asked about — `null` with no folder open: there is nothing to ask. */
  readonly folder: string | null;
  readonly listing: TerminalListing | undefined;
  readonly loading: boolean;
  readonly error: AppError | null;
  reload(): void;
}

/**
 * Whether the terminal is on for this person, the window of their sign-in and the ceilings — as the
 * server answers them for the folder the workbench leads to; the answer is the same for any folder
 * but the list of terminals.
 */
export function useTerminalFacts(): TerminalFacts {
  const folder = useWorkbenchTarget(true);
  const query = useQuery<TerminalListing, AppError>({
    queryKey: ['terminal', 'facts', folder],
    queryFn: folder === null ? skipToken : () => fetchTerminals(folder),
    staleTime: 30_000,
  });

  const { data: listing, error, isPending, refetch } = query;
  const reload = (): void => {
    void refetch();
  };

  return { folder, listing, error, reload, loading: folder !== null && isPending };
}
