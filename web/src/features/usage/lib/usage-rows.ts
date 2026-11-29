import { Eye, Filter, FolderOpen, MessageSquareText } from 'lucide-react';
import type { TFunction } from 'i18next';

import type { SelectionBarAction } from '@/shared/components/SelectionActionBar';
import { folderName } from '@/shared/lib/folder-name';
import { formatInstant } from './usage-format';
import type { UsageSearch } from './usage-search';
import type { UsageNavigation, UsageSearchChange } from './usage-view';
import type { UsageDimension, UsageRow } from '../types/usage';

/** How many characters of an id stand for it when a conversation has no title (S-43). */
const SHORT_ID = 8;

/** What a row is called, as the table shows it — and the full name, for the tooltip. */
export interface RowName {
  readonly short: string;
  readonly full: string;
}

/**
 * The name of a row (B-17): a folder by its last segment, the path in full on hover; a session by
 * when it started and its model; a conversation by its title, or a short id when the history could
 * not say; a model by itself.
 */
export function rowName(
  row: UsageRow,
  dimension: UsageDimension,
  context: { readonly locale: string; readonly timeZone: string; readonly t: TFunction },
): RowName {
  if (dimension === 'folder' && row.folder !== null) {
    return { short: folderName(row.folder), full: row.folder };
  }

  if (dimension === 'session') {
    return sessionName(row, context);
  }

  if (dimension === 'conversation') {
    const id = row.conversationId ?? row.key;
    return { short: row.title ?? id.slice(0, SHORT_ID), full: row.title ?? id };
  }

  const name = row.model ?? row.key;
  return { short: name, full: name };
}

/** A session, by when it started and its main model — and its folder, in full. */
function sessionName(
  row: UsageRow,
  {
    locale,
    timeZone,
    t,
  }: { readonly locale: string; readonly timeZone: string; readonly t: TFunction },
): RowName {
  const started = row.startedAt === null ? row.key : formatInstant(row.startedAt, locale, timeZone);
  const name = t('usage.row.session', { started, model: row.model ?? t('usage.row.noModel') });

  return {
    short: name,
    full: row.folder === null ? name : t('usage.row.sessionIn', { name, folder: row.folder }),
  };
}

/** What the screen needs to act on a row. */
export interface RowActionContext {
  readonly search: UsageSearch;
  readonly onSearch: UsageSearchChange;
  readonly navigation: UsageNavigation;
}

/** "Filter the screen by this row": its folder, or its model. */
function filterAction(
  row: UsageRow,
  dimension: UsageDimension,
  context: RowActionContext,
): SelectionBarAction {
  const byModel = dimension === 'model';

  return {
    id: 'usage.row.filter',
    labelKey: byModel ? 'usage.row.filterModel' : 'usage.row.filterFolder',
    icon: Filter,
    available: () => (byModel ? row.model !== null : row.folder !== null),
    run: () => {
      context.onSearch(
        byModel
          ? { ...context.search, model: row.model === null ? undefined : [row.model] }
          : { ...context.search, folder: row.folder ?? undefined },
      );
    },
  };
}

/** "See the detail": a session's or a conversation's turns. */
function detailAction(
  row: UsageRow,
  dimension: UsageDimension,
  navigation: UsageNavigation,
): SelectionBarAction {
  return {
    id: 'usage.row.detail',
    labelKey: 'usage.row.detail',
    icon: Eye,
    available: () =>
      dimension === 'session'
        ? row.sessionId !== null
        : row.engine !== null && row.conversationId !== null,
    run: () => {
      if (dimension === 'session' && row.sessionId !== null) {
        navigation.openSession(row.sessionId);
      } else if (row.engine !== null && row.conversationId !== null) {
        navigation.openConversationDetail(row.engine, row.conversationId);
      }
    },
  };
}

/** "Open the folder in the workbench". */
function folderAction(row: UsageRow, navigation: UsageNavigation): SelectionBarAction {
  return {
    id: 'usage.row.openFolder',
    labelKey: 'usage.row.openFolder',
    icon: FolderOpen,
    available: () => row.folder !== null,
    run: () => {
      if (row.folder !== null) navigation.openFolder(row.folder);
    },
  };
}

/** "Open the conversation", read in the panel of its folder's tab. */
function conversationAction(row: UsageRow, navigation: UsageNavigation): SelectionBarAction {
  return {
    id: 'usage.row.openConversation',
    labelKey: 'usage.row.openConversation',
    icon: MessageSquareText,
    available: () => row.folder !== null && row.conversationId !== null,
    run: () => {
      if (row.folder !== null && row.conversationId !== null) {
        navigation.openConversation(row.folder, row.conversationId);
      }
    },
  };
}

/**
 * The actions of a row, by its dimension (B-17, S-77) — the first is what pressing the row's name
 * does: a folder or a model filters the screen by itself; a session or a conversation opens its
 * detail.
 */
export function rowActions(
  row: UsageRow,
  dimension: UsageDimension,
  context: RowActionContext,
): SelectionBarAction[] {
  const filter = filterAction(row, dimension, context);
  const folder = folderAction(row, context.navigation);

  if (dimension === 'model') {
    return [filter];
  }

  if (dimension === 'folder') {
    return [filter, folder];
  }

  return [
    detailAction(row, dimension, context.navigation),
    conversationAction(row, context.navigation),
    filter,
    folder,
  ];
}

/** A row as the screen draws it: its name, its actions, and the first of them — its name's press. */
export interface RowView {
  readonly name: RowName;
  readonly actions: readonly SelectionBarAction[];
  readonly primary: SelectionBarAction | undefined;
}

/** The name and the actions of a row, together. */
export function rowView(
  row: UsageRow,
  dimension: UsageDimension,
  context: RowActionContext & {
    readonly locale: string;
    readonly timeZone: string;
    readonly t: TFunction;
  },
): RowView {
  const actions = rowActions(row, dimension, context);
  return { name: rowName(row, dimension, context), actions, primary: actions[0] };
}
