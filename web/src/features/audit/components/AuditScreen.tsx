import { useCallback, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { AuditInvocation } from '@remote-claude/contracts';

import { EmptyState } from '@/shared/components/EmptyState';
import { ListStatus } from '@/shared/components/ListStatus';
import { LoadMore } from '@/shared/components/LoadMore';
import { SidePanel } from '@/shared/components/SidePanel';
import { Button } from '@/shared/components/ui/button';
import { useCopy } from '@/shared/hooks/useCopy';
import { useIsDesktop } from '@/shared/hooks/useMediaQuery';
import { useAuditCommands } from '../hooks/useAuditCommands';
import { useAuditFollow } from '../hooks/useAuditFollow';
import { useScrollMemory } from '../hooks/useScrollMemory';
import { useAuditFacets, useAuditSummary } from '../hooks/useAuditSummary';
import { useAuditTimeline } from '../hooks/useAuditTimeline';
import type { AuditTimeline } from '../hooks/useAuditTimeline';
import { auditKeys } from '../lib/audit-keys';
import { effectiveGroup, isFiltered, withoutFilter } from '../lib/audit-search';
import type { AuditSearch } from '../lib/audit-search';
import { isClosedInThePast, periodOf } from '../lib/period';
import { prettyJson } from '../lib/json-view';
import type { TimelineItem } from '../lib/timeline';
import type { ConversationTarget, SessionTarget } from './AuditDetail';
import { InvocationReading } from './AuditItemPages';
import { AuditFilterBar } from './AuditFilterBar';
import { AuditList, itemId, moveRowFocus, rowIdOf } from './AuditList';
import type { AuditRowHandlers } from './AuditList';
import { AuditSummaryCards } from './AuditSummaryCards';
import { EventDetail } from './EventLine';
import type { EventActions } from './EventLine';
import { NewEntriesNotice } from './NewEntriesNotice';

export interface AuditScreenProps {
  readonly search: AuditSearch;
  onSearch(next: AuditSearch, options?: { readonly replace?: boolean }): void;
  onOpenRule(ruleId: string): void;
  /** Opens a phone the facts of the account name (B-26). */
  onOpenDevice(deviceId: string): void;
  /** Opens the conversation an invocation ran in, at the call (B-27). */
  onOpenConversation(target: ConversationTarget): void;
  /** Opens the live session of an invocation, where its whole diff is (B-28). */
  onOpenSession(target: SessionTarget): void;
  /** Opens an item at its permanent address — the whole page, below `md` (B-22, S-97). */
  onOpenPage(id: string): void;
  /** The absolute link of an item's permanent address, for "copy link" (S-93). */
  linkOf(id: string): string;
}

/**
 * The trail explained (plan 14, F2): the period in numbers, the filters, one row per invocation with
 * the facts of the account between them, and the story of the one open, beside the list from `md`.
 *
 * Hooks only — no service, no `api.ts` (docs/architecture/web/01-architecture.md).
 */
export function AuditScreen({
  search,
  onSearch,
  onOpenRule,
  onOpenDevice,
  onOpenConversation,
  onOpenSession,
  onOpenPage,
  linkOf,
}: AuditScreenProps): React.JSX.Element {
  const isDesktop = useIsDesktop();
  const queryClient = useQueryClient();
  // The instant a preset's period is computed at: the moment the search was applied, or the list
  // started again — never every render, which would be a new query each time.
  const [appliedAt, setAppliedAt] = useState(() => ({ search, now: new Date() }));
  if (appliedAt.search !== search) {
    setAppliedAt({ search, now: new Date() });
  }
  const now = appliedAt.now;

  const timeline = useAuditTimeline(search, now);
  const summary = useAuditSummary(search, now);
  const facets = useAuditFacets(search, now);
  const live = useAuditFollow(timeline.head, !isClosedInThePast(periodOf(search, now), now));
  const { attach: attachList, remember: rememberScroll } = useScrollMemory(
    JSON.stringify(search),
    timeline.items.length > 0,
  );
  const openPage = useCallback(
    (id: string) => {
      rememberScroll();
      onOpenPage(id);
    },
    [onOpenPage, rememberScroll],
  );
  const handlers = useRowHandlers({
    search,
    onSearch,
    onOpenRule,
    onOpenPage: openPage,
    linkOf,
    isDesktop,
  });

  const closeDetail = useCallback(() => {
    onSearch(withoutOpen(search), { replace: true });
    // The focus goes back to the row the detail was of (S-82).
    document
      .getElementById(rowIdOf(String(search.open)))
      ?.querySelector<HTMLElement>('[data-audit-row]')
      ?.focus();
  }, [onSearch, search]);
  useScreenCommands({ search, onSearch, linkOf, closeDetail });

  const restart = useCallback(() => {
    setAppliedAt({ search, now: new Date() });
    void queryClient.invalidateQueries({ queryKey: auditKeys.all() });
  }, [queryClient, search]);

  return (
    <div ref={attachList} className="flex flex-col gap-4">
      <AuditSummaryCards
        summary={summary.data}
        isLoading={summary.isLoading}
        onFilter={(filter) => onSearch({ ...search, ...filter })}
      />
      <AuditFilterBar search={search} facets={facets.data} onSearch={onSearch} />
      <NewEntriesNotice added={live.added} stale={live.stale} onShow={restart} />

      <div className="flex gap-4">
        <div className="min-w-0 flex-1">
          <TimelineArea
            timeline={timeline}
            search={search}
            onSearch={onSearch}
            now={now}
            handlers={handlers}
            compact={!isDesktop}
          />
        </div>
        {isDesktop && search.open !== undefined && (
          <OpenPanel
            openId={search.open}
            items={timeline.items}
            search={search}
            onSearch={onSearch}
            onOpenRule={onOpenRule}
            onOpenDevice={onOpenDevice}
            onOpenConversation={onOpenConversation}
            onOpenSession={onOpenSession}
            linkOf={linkOf}
            onClose={closeDetail}
          />
        )}
      </div>
    </div>
  );
}

/** The commands of the screen, in the palette and on the keyboard (B-25, S-111). */
function useScreenCommands({
  search,
  onSearch,
  linkOf,
  closeDetail,
}: Pick<AuditScreenProps, 'search' | 'onSearch' | 'linkOf'> & { closeDetail(): void }): void {
  const copy = useCopy();
  const open = search.open;
  useAuditCommands({
    detailOpen: open !== undefined,
    filtered: isFiltered(search),
    focusSearch: () => {
      document.querySelector<HTMLInputElement>('[data-audit-filters] input')?.focus();
    },
    move: (step) => {
      moveRowFocus(document, step);
    },
    closeDetail,
    // Available only with the detail open (`detailOpen`), so `open` is there.
    copyLink: () => copy.copy(linkOf(String(open))),
    clearFilters: () => onSearch(withoutFilter(search, 'all')),
  });
}

type ScreenActions = Pick<AuditScreenProps, 'search' | 'onSearch' | 'onOpenRule' | 'linkOf'>;

/** What each row offers — opening it beside the list from `md`, or as its own page below (S-97). */
function useRowHandlers({
  search,
  onSearch,
  onOpenRule,
  onOpenPage,
  linkOf,
  isDesktop,
}: ScreenActions &
  Pick<AuditScreenProps, 'onOpenPage'> & { readonly isDesktop: boolean }): AuditRowHandlers {
  const copy = useCopy();
  return useMemo(
    () => ({
      open: (item: TimelineItem) => {
        const id = itemId(item);
        if (isDesktop) {
          onSearch({ ...search, open: id }, { replace: true });
        } else {
          onOpenPage(id);
        }
      },
      copyInput: (invocation: AuditInvocation) => copy.copy(prettyJson(invocation.input)),
      copyLink: (item: TimelineItem) => copy.copy(linkOf(itemId(item))),
      filterSession: (invocation: AuditInvocation) =>
        onSearch({ ...search, session: invocation.sessionId }),
      filterKind: (invocation: AuditInvocation) => onSearch({ ...search, kind: invocation.kind }),
      filterTool: (invocation: AuditInvocation) =>
        onSearch({ ...search, tool: invocation.origin.native }),
      filterFolder: (folder: string) => onSearch({ ...search, folder }),
      openRule: onOpenRule,
    }),
    [copy, isDesktop, linkOf, onOpenPage, onOpenRule, onSearch, search],
  );
}

/** The list in its four states: loading, failed, empty — or the rows, and "load more". */
function TimelineArea({
  timeline,
  search,
  onSearch,
  now,
  handlers,
  compact,
}: Pick<AuditScreenProps, 'search' | 'onSearch'> & {
  readonly timeline: AuditTimeline;
  readonly now: Date;
  readonly handlers: AuditRowHandlers;
  readonly compact: boolean;
}): React.JSX.Element {
  const { t } = useTranslation();
  const filtered = isFiltered(search);

  if (timeline.items.length === 0) {
    return (
      <ListStatus
        isLoading={timeline.isLoading}
        loadingLabel={t('audit.list.loading')}
        rows={8}
        error={timeline.error}
        onRetry={timeline.reload}
        isEmpty
        emptyTitle={t(filtered ? 'audit.list.emptyFilteredTitle' : 'audit.list.emptyTitle')}
        emptyDescription={t(
          filtered ? 'audit.list.emptyFilteredDescription' : 'audit.list.emptyDescription',
        )}
        emptyAction={
          filtered ? (
            <Button variant="outline" onClick={() => onSearch(withoutFilter(search, 'all'))}>
              {t('audit.filter.clearAll')}
            </Button>
          ) : undefined
        }
      />
    );
  }

  return (
    <>
      <AuditList
        items={timeline.items}
        group={effectiveGroup(search)}
        openId={search.open}
        now={now}
        handlers={handlers}
        compact={compact}
      />
      <LoadMore
        hasMore={timeline.hasMore}
        isLoading={timeline.isLoadingMore}
        error={timeline.moreError}
        onLoadMore={timeline.loadMore}
        label={t('audit.list.loadMore')}
        loadingLabel={t('audit.list.loadingMore')}
      />
    </>
  );
}

/** The item open, beside the list from `md`: an invocation's story, or a fact of the account. */
function OpenPanel({
  openId,
  items,
  search,
  onSearch,
  onOpenRule,
  onOpenDevice,
  onOpenConversation,
  onOpenSession,
  linkOf,
  onClose,
}: ScreenActions & {
  readonly openId: string;
  readonly items: readonly TimelineItem[];
  onOpenDevice(deviceId: string): void;
  onOpenConversation(target: ConversationTarget): void;
  onOpenSession(target: SessionTarget): void;
  onClose(): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const event = openId.startsWith('e:');

  return (
    <SidePanel label={t('audit.detail.title')} className="w-96 shrink-0" onClose={onClose}>
      <div className="mb-2 flex justify-end">
        <Button
          variant="outline"
          aria-label={t('audit.detail.close')}
          title={t('audit.detail.close')}
          onClick={onClose}
        >
          <X aria-hidden className="size-4" />
        </Button>
      </div>
      {event ? (
        <OpenEvent
          id={openId.slice(2)}
          items={items}
          onOpenDevice={onOpenDevice}
          onOpenRule={onOpenRule}
          onOpenConversation={onOpenConversation}
        />
      ) : (
        <InvocationReading
          invocationId={openId}
          link={linkOf(openId)}
          onOpenRule={onOpenRule}
          onFilter={(filter) => onSearch({ ...search, ...filter })}
          onOpenConversation={onOpenConversation}
          onOpenSession={onOpenSession}
        />
      )}
    </SidePanel>
  );
}

function withoutOpen(search: AuditSearch): AuditSearch {
  return Object.fromEntries(
    Object.entries(search).filter(([key]) => key !== 'open'),
  ) as AuditSearch;
}

/** A fact of the account, opened beside the list — the one on screen. */
function OpenEvent({
  id,
  items,
  ...actions
}: EventActions & {
  readonly id: string;
  readonly items: readonly TimelineItem[];
}): React.JSX.Element {
  const { t } = useTranslation();
  const found = items.find((item) => item.type === 'event' && item.event.id === id);
  return found?.type === 'event' ? (
    <EventDetail event={found.event} {...actions} />
  ) : (
    <EmptyState
      title={t('audit.detail.eventGoneTitle')}
      description={t('audit.detail.eventGoneDescription')}
    />
  );
}
