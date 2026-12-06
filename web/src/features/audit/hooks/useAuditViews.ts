import { useCallback, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { AuditView, AuditViewListPayload } from '@remote-claude/contracts';

import type { AppError } from '@/shared/api/errors';
import { auditKeys } from '../lib/audit-keys';
import type { AuditSearch } from '../lib/audit-search';
import { deleteView, fetchViews, renameView, saveView } from '../services/audit.service';

/** The saved views of the trail, and what can be done to them (plan 14, B-23). */
export interface AuditViews {
  readonly views: readonly AuditView[];
  readonly limit: number;
  readonly isLoading: boolean;
  readonly error: AppError | null;
  /** Why the last save, rename or delete failed — `AUDIT_VIEW_*` above all. */
  readonly writeError: AppError | null;
  save(name: string, search: AuditSearch): Promise<AuditView | null>;
  rename(id: string, name: string): Promise<void>;
  /** Deletes, and answers what an "undo" puts back — a save of the same name and filters (S-105). */
  remove(view: AuditView): Promise<void>;
  restore(view: AuditView): Promise<void>;
}

/** The fields of a search a view keeps: the filters, grouping and sort — never the item open. */
export function viewFiltersOf(search: AuditSearch): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(search).filter(([key]) => key !== 'open' && key !== 'view'),
  );
}

/**
 * The saved views, on the server, by user — they follow the user from the browser to the phone (D-10).
 * A double click on "save" is one request key, so one view (S-103).
 */
export function useAuditViews(): AuditViews {
  const queryClient = useQueryClient();
  const query = useQuery<AuditViewListPayload, AppError>({
    queryKey: auditKeys.views(),
    queryFn: fetchViews,
    refetchOnWindowFocus: false,
  });
  const pendingKey = useRef<{ key: string; name: string } | null>(null);
  const refresh = useCallback(
    () => queryClient.invalidateQueries({ queryKey: auditKeys.views() }),
    [queryClient],
  );

  const write = useMutation<unknown, AppError, () => Promise<unknown>>({
    mutationFn: (run) => run(),
    onSettled: () => {
      void refresh();
    },
  });

  const save = useCallback(
    async (name: string, search: AuditSearch): Promise<AuditView | null> => {
      // The same name saved again while the first save travels is the same request (S-103).
      if (pendingKey.current?.name !== name) {
        pendingKey.current = { key: crypto.randomUUID(), name };
      }
      const requestKey = pendingKey.current.key;
      const saved = (await write
        .mutateAsync(() => saveView({ name, filters: viewFiltersOf(search), requestKey }))
        .catch(() => null)) as AuditView | null;
      pendingKey.current = null;
      return saved;
    },
    [write],
  );

  return {
    views: query.data?.views ?? [],
    limit: query.data?.limit ?? 0,
    isLoading: query.isPending,
    error: query.error,
    writeError: write.error,
    save,
    rename: async (id, name) => {
      await write.mutateAsync(() => renameView(id, name)).catch(() => undefined);
    },
    remove: async (view) => {
      await write.mutateAsync(() => deleteView(view.id)).catch(() => undefined);
    },
    restore: async (view) => {
      await write
        .mutateAsync(() =>
          saveView({ name: view.name, filters: view.filters, requestKey: crypto.randomUUID() }),
        )
        .catch(() => undefined);
    },
  };
}
