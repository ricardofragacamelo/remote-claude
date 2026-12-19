import { useMemo, useState } from 'react';

import { visibleSettings } from '../lib/setting-filters';
import type {
  Setting,
  SettingFilter,
  SettingGroup,
  SettingsView,
  SettingTexts,
} from '../types/installation-settings';

/** One accordion as the screen draws it now. */
export interface VisibleGroup {
  readonly group: SettingGroup;
  readonly settings: readonly Setting[];
  /** How many of its variables the screen stored. */
  readonly changed: number;
  readonly total: number;
  readonly open: boolean;
}

/** The search, the filter and the accordions of the section. */
export interface SettingsViewState {
  readonly query: string;
  setQuery(query: string): void;
  readonly filter: SettingFilter;
  setFilter(filter: SettingFilter): void;
  readonly groups: readonly VisibleGroup[];
  /** Whether a search or a filter is on: the accordions with results open, the rest hide. */
  readonly narrowed: boolean;
  toggle(groupId: string): void;
  openAll(): void;
  closeAll(): void;
  clear(): void;
}

/**
 * What the section shows (S-84, S-85, S-86, S-139, S-141): filtered in memory, never asked again —
 * a few hundred variables answer a keystroke at once. While a search or a filter is on, the groups
 * with results are open and the empty ones are gone; clearing them gives back the accordions as the
 * person left them.
 */
export function useSettingsView(
  view: SettingsView | undefined,
  textsOf: (setting: Setting) => SettingTexts,
  opened?: string,
): SettingsViewState {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<SettingFilter>('all');
  // A link may name a group to open at first — "Email and webhooks", from Settings › Email.
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(
    () => new Set(opened === undefined ? [] : [opened]),
  );
  const narrowed = query.trim() !== '' || filter !== 'all';

  const groups = useMemo(() => {
    const all = view?.groups ?? [];
    return all
      .map((group) => {
        const own = (view?.settings ?? []).filter((setting) => setting.group === group.id);
        const settings = visibleSettings(own, filter, query, textsOf);
        return {
          group,
          settings,
          changed: own.filter((setting) => setting.revision !== '0').length,
          total: own.length,
          open: narrowed ? settings.length > 0 : expanded.has(group.id),
        };
      })
      .filter((entry) => !narrowed || entry.settings.length > 0);
  }, [view, filter, query, textsOf, narrowed, expanded]);

  return {
    query,
    setQuery,
    filter,
    setFilter,
    groups,
    narrowed,
    toggle: (groupId) => {
      setExpanded((current) => {
        const next = new Set(current);
        if (next.has(groupId)) next.delete(groupId);
        else next.add(groupId);
        return next;
      });
    },
    openAll: () => {
      setExpanded(new Set((view?.groups ?? []).map((group) => group.id)));
    },
    closeAll: () => {
      setExpanded(new Set());
    },
    clear: () => {
      setQuery('');
      setFilter('all');
    },
  };
}
