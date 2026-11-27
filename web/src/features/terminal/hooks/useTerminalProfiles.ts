import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { AppError } from '@/shared/api/errors';
import { fetchProfiles, saveProfiles } from '../services/terminal.service';
import type { ProfilesInput, TerminalProfiles } from '../types/terminal';

/** Where the cache keeps the caller's profiles. */
export const PROFILES_KEY = ['terminal', 'profiles'] as const;

/** The caller's shell profiles, and the way to keep new ones (plan 12, B-21). */
export interface TerminalProfilesControl {
  readonly profiles: TerminalProfiles | undefined;
  readonly loading: boolean;
  readonly error: AppError | null;
  readonly saving: boolean;

  /** What the last save was refused with — `INVALID_INPUT` carries each field in `details[]`. */
  readonly saveError: AppError | null;
  reload(): void;

  /** Keeps the profiles; answers the refusal, or `null` when the server took them. */
  save(input: ProfilesInput): Promise<AppError | null>;
}

/** The caller's profiles, read once a minute at most — they follow the user, not the browser. */
export function useTerminalProfiles(enabled = true): TerminalProfilesControl {
  const client = useQueryClient();
  const query = useQuery<TerminalProfiles, AppError>({
    queryKey: PROFILES_KEY,
    queryFn: fetchProfiles,
    staleTime: 60_000,
    enabled,
  });
  const mutation = useMutation<TerminalProfiles, AppError, ProfilesInput>({
    mutationFn: saveProfiles,
    onSuccess: (saved) => {
      client.setQueryData(PROFILES_KEY, saved);
    },
  });

  return {
    profiles: query.data,
    loading: query.isPending && enabled,
    error: query.error,
    saving: mutation.isPending,
    saveError: mutation.error,
    reload: () => {
      void query.refetch();
    },
    save: (input) =>
      mutation.mutateAsync(input).then(
        () => null,
        (error: unknown) => error as AppError,
      ),
  };
}
