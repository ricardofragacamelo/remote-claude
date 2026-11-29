import { useCallback, useMemo } from 'react';
import { useNavigate, useParams, useRouterState, useSearch } from '@tanstack/react-router';

import { USAGE_SHORTCUT_COMMANDS, UsageScreen } from '@/features/usage';
import type { UsageScreenProps, UsageSearch, UsageSubject } from '@/features/usage';
import { useShellShortcuts } from './screen-shortcuts';
import { workbenchLocation } from './workbench-location';

/**
 * The navigation of the usage screen, resolved against the router on screen: a row's folder opens
 * its tab of the workbench, a conversation opens read in the panel of its folder's tab, a detail opens
 * beside the screen with the filters kept (plan 16, B-17, B-19).
 */
function useUsageNavigation(search: UsageSearch): UsageScreenProps['navigation'] {
  const navigate = useNavigate();

  return useMemo(
    () => ({
      openFolder: (folder: string) => {
        void navigate({ href: workbenchLocation({ folder }) });
      },
      openConversation: (folder: string, conversation: string) => {
        void navigate({ href: workbenchLocation({ folder, conversation }) });
      },
      openSession: (sessionId: string) => {
        void navigate({ to: '/usage/sessions/$sessionId', params: { sessionId }, search });
      },
      openConversationDetail: (engine: string, conversationId: string) => {
        void navigate({
          to: '/usage/conversations/$engine/$conversationId',
          params: { engine, conversationId },
          search,
        });
      },
      openWorkbench: () => {
        void navigate({ to: '/' });
      },
    }),
    [navigate, search],
  );
}

/**
 * `/usage` and the two details beside it (plan 16, B-05): the tab, the period, the filters, the
 * chart's view and a table's order in the search — a link reproduces the screen (S-06) —, and moving
 * to the same search again is no step of the back button (S-75).
 */
function UsageFrame({ detail }: { readonly detail?: UsageSubject }): React.JSX.Element {
  const search = useSearch({ strict: false }) as UsageSearch;
  const navigate = useNavigate();
  const path = useRouterState({ select: (state) => state.location.pathname });
  const shortcuts = useShellShortcuts(USAGE_SHORTCUT_COMMANDS);
  const navigation = useUsageNavigation(search);

  const onSearch = useCallback(
    (next: UsageSearch, options?: { readonly replace?: boolean }) => {
      if (JSON.stringify(next) === JSON.stringify(search)) {
        return;
      }

      void navigate({ to: path, search: next, replace: options?.replace === true });
    },
    [navigate, path, search],
  );

  const onCloseDetail = useCallback(() => {
    void navigate({ to: '/usage', search });
  }, [navigate, search]);

  return (
    <UsageScreen
      search={search}
      onSearch={onSearch}
      navigation={navigation}
      detail={detail}
      onCloseDetail={onCloseDetail}
      shortcuts={shortcuts}
    />
  );
}

/** `/usage`. */
export function UsageRoute(): React.JSX.Element {
  return <UsageFrame />;
}

/** `/usage/sessions/$sessionId` — the screen, with the session's detail beside it. */
export function UsageSessionRoute(): React.JSX.Element {
  const { sessionId } = useParams({ from: '/_frame/usage/sessions/$sessionId' });
  const detail = useMemo((): UsageSubject => ({ kind: 'session', sessionId }), [sessionId]);

  return <UsageFrame detail={detail} />;
}

/** `/usage/conversations/$engine/$conversationId` — the screen, with the conversation's detail. */
export function UsageConversationRoute(): React.JSX.Element {
  const { engine, conversationId } = useParams({
    from: '/_frame/usage/conversations/$engine/$conversationId',
  });
  const detail = useMemo(
    (): UsageSubject => ({ kind: 'conversation', engine, conversationId }),
    [engine, conversationId],
  );

  return <UsageFrame detail={detail} />;
}
