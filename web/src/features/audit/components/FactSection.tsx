import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { LoadedList } from '@/shared/components/LoadedList';
import type { ListKeys } from '@/shared/components/LoadedList';
import { LoadMore } from '@/shared/components/LoadMore';
import type { AccountFacts } from '../hooks/useAccountFacts';

/** How one fact reads: what was done, the row's accessible name given the instant, what to. */
export interface FactView {
  readonly title: string;
  label(when: string): string;
  readonly body: ReactNode;
}

/** The keys of a section: its list's five, and the two of its "load more". */
export interface FactSectionKeys extends ListKeys {
  readonly loadMore: string;
  readonly loadingMore: string;
}

/**
 * A section of account facts on `/audit` — the files (plan 07, B-29), the usage budgets (plan 16,
 * S-123): its four states, its rows, and the way to the next page. Its failure is said here; the
 * trail above carries on (S-197).
 */
export function FactSection<F extends { readonly id: string; readonly at: string }>({
  keys,
  facts,
  view,
}: {
  readonly keys: FactSectionKeys;
  readonly facts: AccountFacts<F>;
  view(fact: F): FactView;
}): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col gap-4">
      <LoadedList
        keys={keys}
        isLoading={facts.isLoading}
        error={facts.error}
        isEmpty={facts.facts.length === 0}
        onRetry={facts.reload}
      >
        {facts.facts.map((fact) => {
          const shown = view(fact);
          return (
            <FactRow key={fact.id} at={fact.at} title={shown.title} label={shown.label}>
              {shown.body}
            </FactRow>
          );
        })}
      </LoadedList>
      <LoadMore
        hasMore={facts.hasMore}
        isLoading={facts.isLoadingMore}
        error={facts.moreError}
        onLoadMore={facts.loadMore}
        label={t(keys.loadMore)}
        loadingLabel={t(keys.loadingMore)}
      />
    </div>
  );
}

/**
 * One fact of a section: what was done and when — in the active language —, what it was done to,
 * and by whom.
 *
 * @param label the row's accessible name, given the instant as written on screen
 */
function FactRow({
  at,
  title,
  label,
  children,
}: {
  readonly at: string;
  readonly title: string;
  label(when: string): string;
  readonly children: ReactNode;
}): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const when = new Date(at).toLocaleString(i18n.language, {
    dateStyle: 'medium',
    timeStyle: 'medium',
  });

  return (
    <li
      className="flex flex-col gap-1 rounded-lg border border-border p-3"
      aria-label={label(when)}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-sm font-medium">{title}</span>
        <time dateTime={at} className="text-xs text-muted-foreground">
          {when}
        </time>
      </div>
      {children}
      <span className="text-xs text-muted-foreground">{t('audit.files.byYou')}</span>
    </li>
  );
}
