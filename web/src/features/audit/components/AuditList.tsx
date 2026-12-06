import { Copy, ExternalLink, Filter, FolderSearch, Link2, ScrollText } from 'lucide-react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import type { AuditEventFact, AuditInvocation } from '@remote-claude/contracts';

import { SelectableTableRow } from '@/shared/components/SelectableTableRow';
import type { SelectionBarAction } from '@/shared/components/SelectionActionBar';
import { cn } from '@/shared/lib/utils';
import type { AuditGroup } from '../lib/audit-search';
import { groupItems } from '../lib/grouping';
import { itemKey } from '../lib/timeline';
import type { TimelineItem } from '../lib/timeline';
import {
  DecisionChip,
  DurationCell,
  FolderCell,
  OutcomeChip,
  ToolCell,
  WhenCell,
} from './AuditRowParts';
import { EventLine } from './EventLine';

/** What a row offers, in its menu and in the command palette alike (S-83). */
export interface AuditRowHandlers {
  open(item: TimelineItem): void;
  copyInput(invocation: AuditInvocation): void;
  copyLink(item: TimelineItem): void;
  filterSession(invocation: AuditInvocation): void;
  filterKind(invocation: AuditInvocation): void;
  filterTool(invocation: AuditInvocation): void;
  filterFolder(folder: string): void;
  openRule(ruleId: string): void;
}

export interface AuditListProps {
  readonly items: readonly TimelineItem[];
  readonly group: AuditGroup;
  readonly openId: string | undefined;
  readonly now: Date;
  readonly handlers: AuditRowHandlers;
  /** Below `md`, the rows are cards with the same content, and no horizontal scroll (S-90). */
  readonly compact: boolean;
}

/** The menu of an invocation's row — the same actions the palette offers. */
export function invocationActions(
  invocation: AuditInvocation,
  handlers: AuditRowHandlers,
  item: TimelineItem,
): SelectionBarAction[] {
  const always = (): boolean => true;
  const ruleId = invocation.decision.ruleId;
  const folder = invocation.folder;
  return [
    {
      id: 'copyInput',
      labelKey: 'audit.action.copyInput',
      icon: Copy,
      available: always,
      run: () => handlers.copyInput(invocation),
    },
    {
      id: 'copyLink',
      labelKey: 'audit.action.copyLink',
      icon: Link2,
      available: always,
      run: () => handlers.copyLink(item),
    },
    {
      id: 'filterSession',
      labelKey: 'audit.action.filterSession',
      icon: Filter,
      available: always,
      run: () => handlers.filterSession(invocation),
    },
    {
      id: 'filterKind',
      labelKey: 'audit.action.filterKind',
      icon: Filter,
      available: always,
      run: () => handlers.filterKind(invocation),
    },
    {
      id: 'filterTool',
      labelKey: 'audit.action.filterTool',
      icon: Filter,
      available: always,
      run: () => handlers.filterTool(invocation),
    },
    // The folder — only when the line recorded one.
    ...(folder === null
      ? []
      : [
          {
            id: 'filterFolder',
            labelKey: 'audit.action.filterFolder',
            icon: FolderSearch,
            available: always,
            run: () => handlers.filterFolder(folder),
          },
        ]),
    // The rule that answered — only when one did.
    ...(ruleId === null
      ? []
      : [
          {
            id: 'openRule',
            labelKey: 'audit.action.openRule',
            icon: ScrollText,
            available: always,
            run: () => handlers.openRule(ruleId),
          },
        ]),
  ];
}

/** The menu of a fact's row. */
function eventActions(item: TimelineItem, handlers: AuditRowHandlers): SelectionBarAction[] {
  return [
    {
      id: 'open',
      labelKey: 'audit.action.open',
      icon: ExternalLink,
      available: () => true,
      run: () => handlers.open(item),
    },
    {
      id: 'copyLink',
      labelKey: 'audit.action.copyLink',
      icon: Link2,
      available: () => true,
      run: () => handlers.copyLink(item),
    },
  ];
}

/** The id of a row in the page, so the keyboard and the panel can find it. */
export function rowId(item: TimelineItem): string {
  return rowIdOf(itemId(item));
}

/** The id of the row of an item, by the item's own id — what the focus goes back to (S-82). */
export function rowIdOf(id: string): string {
  return `audit-row-${id.replace(':', '-')}`;
}

/**
 * The list of the trail (plan 14, B-19): one row per invocation, the facts of the account between them,
 * grouped when asked — a group that crosses pages stays one header (S-81). ↑/↓ and `j`/`k` move,
 * `Enter` opens, as a grid does (S-82); the menu of a row is its context menu (S-83).
 */
/** The columns of the table: what each says, and from which width it shows. */
const COLUMNS: readonly { readonly key: string; readonly className: string }[] = [
  { key: 'audit.column.tool', className: '' },
  { key: 'audit.column.folder', className: 'hidden w-32 @2xl:table-cell' },
  { key: 'audit.column.decision', className: 'w-36' },
  { key: 'audit.column.outcome', className: 'w-32' },
  { key: 'audit.column.duration', className: 'hidden w-20 @xl:table-cell' },
  { key: 'audit.column.when', className: 'w-28' },
];

/** How far a key moves the focus among the rows. */
const STEPS: Readonly<Record<string, 1 | -1>> = { ArrowDown: 1, ArrowUp: -1 };

/** Moves the focus to the next or the previous row under `root` — the first one when none has it. */
export function moveRowFocus(root: ParentNode, step: 1 | -1): void {
  const rows = [...root.querySelectorAll<HTMLElement>('[data-audit-row]')];
  const current = rows.indexOf(document.activeElement as HTMLElement);
  const next = rows[Math.min(rows.length - 1, Math.max(0, current + step))];
  if (next !== undefined) {
    next.focus();
  }
}

export function AuditList({
  items,
  group,
  openId,
  now,
  handlers,
  compact,
}: AuditListProps): React.JSX.Element {
  const { t } = useTranslation();
  const groups = groupItems(items, group);
  const propsOf = (item: TimelineItem): ItemProps => ({
    item,
    now,
    open: openId === itemId(item),
    handlers,
  });

  return (
    <div
      role="group"
      aria-label={t('audit.list.title')}
      className="@container flex flex-col gap-4"
      data-audit-list
    >
      {groups.map((section) => (
        <section key={section.key} aria-label={section.name ?? t('audit.list.title')}>
          {group !== 'none' && (
            <h2 className="mb-1 flex items-center gap-2 font-ui text-ui-sm text-muted-foreground">
              <span className="truncate">{groupHeading(section.key, section.name, t)}</span>
              <span className="tabular-nums">
                {t('audit.group.count', { count: section.items.length })}
              </span>
            </h2>
          )}
          {compact ? (
            <ul className="flex flex-col gap-2">
              {section.items.map((item) => (
                <li key={itemKey(item)}>
                  <AuditCard {...propsOf(item)} />
                </li>
              ))}
            </ul>
          ) : (
            <table className="w-full table-fixed text-ui-sm">
              <caption className="sr-only">{t('audit.list.title')}</caption>
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  {COLUMNS.map((column) => (
                    <th
                      key={column.key}
                      scope="col"
                      className={cn('p-2 font-ui', column.className)}
                    >
                      {t(column.key)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {section.items.map((item) => (
                  <AuditRow key={itemKey(item)} {...propsOf(item)} />
                ))}
              </tbody>
            </table>
          )}
        </section>
      ))}
    </div>
  );
}

/** The heading of a group: the folder, the kind, the session or the turn — or the facts of the account. */
function groupHeading(key: string, name: string | null, t: TFunction): string {
  if (key === 'events') {
    return t('audit.group.events');
  }
  return name ?? t('audit.group.unknown');
}

/** The id the panel opens an item by: an invocation's anchor, or `e:` and a fact's id. */
export function itemId(item: TimelineItem): string {
  return item.type === 'invocation' ? item.invocation.id : `e:${item.event.id}`;
}

interface ItemProps {
  readonly item: TimelineItem;
  readonly now: Date;
  readonly open: boolean;
  readonly handlers: AuditRowHandlers;
}

function AuditRow({ item, now, open, handlers }: ItemProps): React.JSX.Element {
  const { t } = useTranslation();
  const actions =
    item.type === 'invocation'
      ? invocationActions(item.invocation, handlers, item)
      : eventActions(item, handlers);

  return (
    <SelectableTableRow
      id={rowId(item)}
      ariaLabel={t('audit.row.menu')}
      actions={actions}
      className={cn('cursor-pointer border-b border-border focus:outline-2', open && 'bg-accent')}
      onDoubleClick={() => handlers.open(item)}
    >
      {item.type === 'invocation' ? (
        <InvocationCells
          invocation={item.invocation}
          now={now}
          onOpen={() => handlers.open(item)}
        />
      ) : (
        <EventCells event={item.event} now={now} onOpen={() => handlers.open(item)} />
      )}
    </SelectableTableRow>
  );
}

/** The keys of a row: `Enter` opens it, the arrows move to the next or the previous one (S-82). */
function rowKeys(onOpen: () => void): (event: React.KeyboardEvent) => void {
  return (event) => {
    const step = STEPS[event.key];
    if (event.key === 'Enter') {
      event.preventDefault();
      onOpen();
    } else if (step !== undefined) {
      event.preventDefault();
      moveRowFocus(document, step);
    }
  };
}

/** The cell of a row that takes the focus: a click or `Enter` opens it, the arrows move (S-82). */
function RowButton({
  onOpen,
  children,
}: {
  onOpen(): void;
  readonly children: React.ReactNode;
}): React.JSX.Element {
  return (
    <button
      type="button"
      data-audit-row
      onClick={onOpen}
      onKeyDown={rowKeys(onOpen)}
      className="block w-full min-w-0 text-left"
    >
      {children}
    </button>
  );
}

/** What the cells of a row get besides their item. */
interface CellsProps {
  readonly now: Date;
  onOpen(): void;
}

function InvocationCells({
  invocation,
  now,
  onOpen,
}: CellsProps & { readonly invocation: AuditInvocation }): React.JSX.Element {
  return (
    <>
      <td className="p-2">
        <RowButton onOpen={onOpen}>
          <ToolCell invocation={invocation} />
        </RowButton>
      </td>
      <td className="hidden p-2 @2xl:table-cell">
        <FolderCell folder={invocation.folder} />
      </td>
      <td className="p-2">
        <DecisionChip invocation={invocation} />
      </td>
      <td className="p-2">
        <OutcomeChip invocation={invocation} />
      </td>
      <td className="hidden p-2 @xl:table-cell">
        <DurationCell invocation={invocation} />
      </td>
      <td className="p-2 text-muted-foreground">
        <WhenCell at={invocation.at} now={now} />
      </td>
    </>
  );
}

function EventCells({
  event,
  now,
  onOpen,
}: CellsProps & { readonly event: AuditEventFact }): React.JSX.Element {
  return (
    <>
      <td className="p-2" colSpan={5}>
        <RowButton onOpen={onOpen}>
          <EventLine event={event} />
        </RowButton>
      </td>
      <td className="p-2 text-muted-foreground">
        <WhenCell at={event.at} now={now} />
      </td>
    </>
  );
}

/** A row as a card, below `md`: the same content as the columns (S-90). */
function AuditCard({ item, now, open, handlers }: ItemProps): React.JSX.Element {
  return (
    <button
      type="button"
      data-audit-row
      onClick={() => handlers.open(item)}
      className={cn(
        'flex w-full min-w-0 flex-col gap-1 rounded border border-border p-2 text-left',
        open && 'bg-accent',
      )}
    >
      {item.type === 'invocation' ? (
        <>
          <ToolCell invocation={item.invocation} />
          <span className="flex flex-wrap items-center gap-2 text-ui-xs">
            <DecisionChip invocation={item.invocation} />
            <OutcomeChip invocation={item.invocation} />
            <DurationCell invocation={item.invocation} />
            <FolderCell folder={item.invocation.folder} />
            <WhenCell at={item.invocation.at} now={now} />
          </span>
        </>
      ) : (
        <>
          <EventLine event={item.event} />
          <span className="text-ui-xs text-muted-foreground">
            <WhenCell at={item.event.at} now={now} />
          </span>
        </>
      )}
    </button>
  );
}
