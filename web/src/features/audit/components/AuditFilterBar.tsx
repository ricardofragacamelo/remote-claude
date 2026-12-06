import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { AuditFacetsPayload } from '@remote-claude/contracts';

import { FilterSelect } from '@/shared/components/FilterSelect';
import { SearchField } from '@/shared/components/SearchField';
import { Button } from '@/shared/components/ui/button';
import { useSearchDraft } from '@/shared/hooks/useSearchDraft';
import { folderName } from '@/shared/lib/folder-name';
import { kindShortName } from '@/shared/lib/tool-label';
import { cn } from '@/shared/lib/utils';
import {
  AUDIT_GROUPS,
  AUDIT_SORTS,
  DECISION_FILTERS,
  FILTER_FIELDS,
  OUTCOME_FILTERS,
  PERIOD_PRESETS,
  patched,
} from '../lib/audit-search';
import type { AuditSearch, AuditSearchPatch } from '../lib/audit-search';
import { withoutFilter } from '../lib/audit-search';
import {
  DECISION_FILTER_KEYS,
  FILTER_FIELD_KEYS,
  GROUP_KEYS,
  OUTCOME_FILTER_KEYS,
  PERIOD_KEYS,
  SORT_KEYS,
} from '../lib/audit-labels';

/** The shortest search the server takes — a shorter one is said inline, before it is sent (S-88). */
const MIN_SEARCH = 3;

export interface AuditFilterBarProps {
  readonly search: AuditSearch;
  readonly facets: AuditFacetsPayload | null;
  onSearch(next: AuditSearch, options?: { readonly replace?: boolean }): void;
}

/** One value of a multi-choice filter, on or off. */
function toggled<T extends string>(values: readonly T[] | undefined, value: T): T[] | undefined {
  const current = values ?? [];
  const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
  return next.length === 0 ? undefined : next;
}

/**
 * The filters of the trail (plan 14, B-20): every one is chosen, none asks for an id — the session by
 * its folder, title and date, the kind and the folder from what the period saw, decision and outcome
 * as chips, the period by presets, and the search in the input, sent once the typing settles (S-88).
 */
export function AuditFilterBar({
  search,
  facets,
  onSearch,
}: AuditFilterBarProps): React.JSX.Element {
  const { t } = useTranslation();
  const set = (patch: AuditSearchPatch): void => {
    onSearch(patched(search, patch));
  };
  const { draft, setDraft } = useSearchDraft(search.q, (q) => {
    onSearch(patched(search, { q: q !== undefined && q.length >= MIN_SEARCH ? q : undefined }), {
      replace: true,
    });
  });
  const typed = draft.trim().length;

  return (
    <div className="flex flex-col gap-2" data-audit-filters>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-48 flex-1">
          <SearchField label={t('audit.filter.search')} value={draft} onChange={setDraft} />
          {typed > 0 && typed < MIN_SEARCH && (
            <p className="mt-1 text-ui-xs text-muted-foreground" role="status">
              {t('audit.filter.searchTooShort', { count: MIN_SEARCH })}
            </p>
          )}
        </div>
        <Selectors search={search} facets={facets} set={set} />
      </div>
      <Chips search={search} set={set} />
      <Order search={search} set={set} />
      <ActiveFilters search={search} onSearch={onSearch} />
    </div>
  );
}

/** What a selector sends: nothing chosen is the filter taken away. */
function chosen(value: string): string | undefined {
  return value === '' ? undefined : value;
}

interface PartProps {
  readonly search: AuditSearch;
  set(patch: AuditSearchPatch): void;
}

/** The session, the kind and the folder — each from what the period saw, never typed (S-84). */
function Selectors({
  search,
  facets,
  set,
}: PartProps & { readonly facets: AuditFacetsPayload | null }): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const dateOf = (iso: string): string => new Date(iso).toLocaleDateString(i18n.language);

  return (
    <>
      <FilterSelect
        label={t('audit.filter.session')}
        value={search.session ?? ''}
        options={[
          { value: '', label: t('audit.filter.anySession') },
          ...(facets?.sessions ?? []).map((session) => ({
            value: session.sessionId,
            label: t('audit.filter.sessionOption', {
              folder:
                session.folder === null ? t('audit.row.noFolder') : folderName(session.folder),
              title: session.title ?? t('audit.filter.untitled'),
              date: dateOf(session.lastAt),
            }),
          })),
        ]}
        onChange={(value) => set({ session: chosen(value) })}
      />
      <FilterSelect
        label={t('audit.filter.kind')}
        value={search.kind ?? ''}
        options={[
          { value: '', label: t('audit.filter.anyKind') },
          ...(facets?.kinds ?? []).flatMap((kind) =>
            kind.kind === null
              ? []
              : [{ value: kind.kind, label: counted(kindShortName(kind.kind, t), kind.count) }],
          ),
        ]}
        onChange={(value) => set({ kind: chosen(value) })}
      />
      <FilterSelect
        label={t('audit.filter.folder')}
        value={search.folder ?? ''}
        options={[
          { value: '', label: t('audit.filter.anyFolder') },
          ...(facets?.folders ?? []).flatMap((folder) =>
            folder.folder === null
              ? []
              : [{ value: folder.folder, label: counted(folderName(folder.folder), folder.count) }],
          ),
        ]}
        onChange={(value) => set({ folder: chosen(value) })}
      />
    </>
  );
}

/** A choice with how many the period has of it. */
function counted(name: string, count: number): string {
  return `${name} (${String(count)})`;
}

/** The period by presets, and decision and outcome as chips that toggle (B-20). */
function Chips({ search, set }: PartProps): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <div
      className="flex flex-wrap items-center gap-1"
      role="group"
      aria-label={t('audit.filter.period')}
    >
      {PERIOD_PRESETS.filter((preset) => preset !== 'custom').map((preset) => (
        <ChipButton
          key={preset}
          pressed={search.preset === preset}
          onClick={() =>
            set({
              preset: search.preset === preset ? undefined : preset,
              from: undefined,
              to: undefined,
            })
          }
        >
          {t(PERIOD_KEYS[preset])}
        </ChipButton>
      ))}
      <span className="mx-1 h-4 w-px bg-border" aria-hidden />
      {DECISION_FILTERS.map((decision) => (
        <ChipButton
          key={decision}
          pressed={search.decision?.includes(decision) ?? false}
          onClick={() => set({ decision: toggled(search.decision, decision) })}
        >
          {t(DECISION_FILTER_KEYS[decision])}
        </ChipButton>
      ))}
      <span className="mx-1 h-4 w-px bg-border" aria-hidden />
      {OUTCOME_FILTERS.map((outcome) => (
        <ChipButton
          key={outcome}
          pressed={search.outcome?.includes(outcome) ?? false}
          onClick={() => set({ outcome: toggled(search.outcome, outcome) })}
        >
          {t(OUTCOME_FILTER_KEYS[outcome])}
        </ChipButton>
      ))}
    </div>
  );
}

/** The grouping and the order of the list (D-11, S-159). */
function Order({ search, set }: PartProps): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <div className="flex flex-wrap items-end gap-2">
      <FilterSelect
        label={t('audit.filter.group')}
        value={search.group ?? 'none'}
        options={AUDIT_GROUPS.map((group) => ({ value: group, label: t(GROUP_KEYS[group]) }))}
        onChange={(value) =>
          set({ group: value === 'none' ? undefined : (value as AuditSearch['group']) })
        }
      />
      <FilterSelect
        label={t('audit.filter.sort')}
        value={`${search.sort ?? 'moment'}:${search.order ?? 'desc'}`}
        options={AUDIT_SORTS.flatMap((sort) =>
          (['desc', 'asc'] as const).map((order) => ({
            value: `${sort}:${order}`,
            label: t(SORT_KEYS[`${sort}:${order}`]),
          })),
        )}
        onChange={(value) => {
          const [sort, order] = value.split(':') as [AuditSearch['sort'], AuditSearch['order']];
          set({
            sort: sort === 'moment' ? undefined : sort,
            order: order === 'desc' ? undefined : order,
          });
        }}
      />
    </div>
  );
}

/** A chip that toggles one value of a filter. */
type ChipButtonProps = React.PropsWithChildren<{ readonly pressed: boolean; onClick(): void }>;

function ChipButton({ pressed, onClick, children }: ChipButtonProps): React.JSX.Element {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        'rounded-full border border-border px-2 py-0.5 text-ui-xs',
        pressed ? 'bg-primary text-primary-foreground' : 'hover:bg-accent',
      )}
    >
      {children}
    </button>
  );
}

/** The filters in effect, as chips that remove them, and "clear all" (B-20). */
function ActiveFilters({
  search,
  onSearch,
}: Pick<AuditFilterBarProps, 'search' | 'onSearch'>): React.JSX.Element | null {
  const { t } = useTranslation();
  const active = FILTER_FIELDS.filter((field) => search[field] !== undefined);
  if (active.length === 0) {
    return null;
  }

  return (
    <ul className="flex flex-wrap items-center gap-1" aria-label={t('audit.filter.active')}>
      {active.map((field) => (
        <li key={field}>
          <button
            type="button"
            onClick={() => onSearch(withoutFilter(search, field))}
            className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-ui-xs"
            aria-label={t('audit.filter.remove', { filter: t(FILTER_FIELD_KEYS[field]) })}
          >
            {t('audit.filter.chip', {
              filter: t(FILTER_FIELD_KEYS[field]),
              value: String(
                Array.isArray(search[field])
                  ? (search[field] as string[]).join(', ')
                  : search[field],
              ),
            })}
            <X aria-hidden className="size-3" />
          </button>
        </li>
      ))}
      <li>
        <Button
          variant="outline"

          onClick={() => onSearch(withoutFilter(search, 'all'))}
        >
          {t('audit.filter.clearAll')}
        </Button>
      </li>
    </ul>
  );
}
