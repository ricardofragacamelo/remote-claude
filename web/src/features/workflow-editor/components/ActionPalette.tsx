import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronsLeft, ChevronsRight, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import type { WorkflowAction, WorkflowPattern } from '@remote-claude/contracts';

import { ACTION_DRAG, CATEGORY_LOOKS, KIND_LOOKS, categoryOf } from '@/features/workflow-flow';
import type { StepCategory } from '@/features/workflow-flow';
import { IconButton } from '@/shared/components/IconButton';
import { PressedChoice } from '@/shared/components/PressedChoice';
import { cn } from '@/shared/lib/utils';
import { actionsFound, catalogText } from '../lib/catalog-text';
import { PatternList } from './PatternList';

export interface ActionPaletteProps {
  readonly actions: readonly WorkflowAction[];
  /** The step a new one goes after — the chosen one; `null` puts it at the end. */
  readonly after: string | null;
  /** Adds a step of [action] — after the chosen step, or at the end (S-56). */
  onAdd(action: WorkflowAction): void;
  /** Folded to a strip of icons (S-59). */
  readonly folded: boolean;
  onFold(): void;
  /** The text is ready to take a step — not while its editor still loads (plan 39). */
  readonly ready?: boolean;
  /** The tab of ready-made patterns (plan 40, B-13) — absent, the palette has only the steps. */
  readonly patterns?: {
    readonly list: readonly WorkflowPattern[] | undefined;
    readonly failed: boolean;
    onInsert(pattern: WorkflowPattern): void;
  };
}

/** The two tabs of the palette (plan 40, B-13). */
type PaletteTab = 'steps' | 'patterns';

/** The order of the groups of the palette (plan 39, D-06). */
const GROUPS: readonly StepCategory[] = ['agent', 'human', 'control', 'notify'];

/** The words of each group — named in full for the check of the catalogues. */
const GROUP_KEYS: Readonly<Record<StepCategory, string>> = {
  agent: 'workflowEditor.palette.groupAgent',
  human: 'workflowEditor.palette.groupHuman',
  control: 'workflowEditor.palette.groupControl',
  notify: 'workflowEditor.palette.groupNotify',
  end: 'workflowEditor.palette.groupControl',
  fail: 'workflowEditor.palette.groupControl',
};

/** The words of an action: its name and the line of what it does. */
function wordsOf(t: TFunction, action: WorkflowAction): { name: string; help: string } {
  return { name: catalogText(t, action.labelKey), help: catalogText(t, action.helpKey) };
}

/** `N` outside a field of text puts the focus in the search (S-55). */
function useSearchKey(input: React.RefObject<HTMLInputElement | null>, on: boolean): void {
  useEffect(() => {
    if (!on) {
      return undefined;
    }
    const onKey = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null;
      const typing =
        target !== null &&
        (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
      if (event.key.toLowerCase() === 'n' && !typing && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [input, on]);
}

/** What an action says on hover: what it does, or the plan that brings it. */
function tipOf(t: TFunction, action: WorkflowAction, help: string): string {
  return action.available
    ? help
    : t('workflowEditor.palette.unavailable', { plan: action.plan ?? 0 });
}

/** One action: the tile of its category, its name and what it does — dragged or clicked. */
function Item({
  action,
  folded,
  onAdd,
  ready,
}: {
  readonly action: WorkflowAction;
  readonly folded: boolean;
  onAdd(action: WorkflowAction): void;
  readonly ready: boolean;
}): React.JSX.Element {
  const { t } = useTranslation();
  const Icon = KIND_LOOKS[action.node as keyof typeof KIND_LOOKS]?.icon ?? KIND_LOOKS.step.icon;
  const look = CATEGORY_LOOKS[categoryOf(action.node)];
  const { name, help } = wordsOf(t, action);
  const tip = tipOf(t, action, help);
  const usable = action.available && ready;
  return (
    <li>
      <button
        type="button"
        draggable={usable}
        disabled={!usable}
        title={folded ? `${name} — ${tip}` : tip}
        aria-label={folded ? name : undefined}
        onDragStart={(event) => {
          event.dataTransfer.setData(ACTION_DRAG, action.action);
        }}
        onClick={() => {
          onAdd(action);
        }}
        className={cn(
          'flex w-full items-center gap-2 rounded-md p-1.5 text-left',
          'hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50',
          usable && 'cursor-grab active:cursor-grabbing',
        )}
      >
        <span className={cn('flex size-7 shrink-0 items-center justify-center rounded', look.tile)}>
          <Icon aria-hidden className="size-4" />
        </span>
        {!folded && (
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-ui font-ui-strong">{name}</span>
            <span className="truncate text-ui-xs text-muted-foreground">{help}</span>
          </span>
        )}
      </button>
    </li>
  );
}

/**
 * The palette of actions (plan 36, B-16; plan 39, B-12; D-06): always in view in the drawing mode —
 * search, the groups of the categories, each action with its tile, its name and what it does;
 * dragged onto the canvas, or clicked, when it goes after the chosen step and the palette says so.
 * What this installation does not run waits, folded, with the plan that brings it.
 */
export function ActionPalette(props: ActionPaletteProps): React.JSX.Element {
  const { t } = useTranslation();
  const [tab, setTab] = useState<PaletteTab>('steps');
  const open = !props.folded;
  const ready = props.ready !== false;

  return (
    <section
      aria-label={t('workflowEditor.palette.title')}
      className="flex h-full min-h-0 flex-col border-r bg-sidebar text-sidebar-foreground"
    >
      <div className="flex items-center gap-1 border-b px-2 py-1">
        {open && (
          <h3 className="flex-1 text-ui-sm font-ui-strong uppercase tracking-wide">
            {t('workflowEditor.palette.title')}
          </h3>
        )}
        <IconButton
          icon={props.folded ? ChevronsRight : ChevronsLeft}
          label={t(props.folded ? 'workflowEditor.palette.unfold' : 'workflowEditor.palette.fold')}
          aria-expanded={open}
          onClick={props.onFold}
        />
      </div>
      {open && props.patterns !== undefined && (
        <PressedChoice<PaletteTab>
          label={t('workflowEditor.palette.tabs')}
          value={tab}
          options={[
            ['steps', t('workflowEditor.palette.steps')],
            ['patterns', t('workflowEditor.palette.patterns')],
          ]}
          onChange={setTab}
          size="sm"
          className="border-b px-2 py-1"
        />
      )}
      {open && tab === 'patterns' && props.patterns !== undefined ? (
        <div className="min-h-0 flex-1 overflow-y-auto p-1">
          <PatternList
            patterns={props.patterns.list}
            failed={props.patterns.failed}
            ready={ready}
            onInsert={props.patterns.onInsert}
          />
        </div>
      ) : (
        <StepsTab
          actions={props.actions}
          after={props.after}
          folded={props.folded}
          ready={ready}
          onAdd={props.onAdd}
        />
      )}
    </section>
  );
}

/** The search of the actions, and where a new step goes. */
function PaletteSearch({
  query,
  onQuery,
  after,
}: {
  readonly query: string;
  onQuery(query: string): void;
  readonly after: string | null;
}): React.JSX.Element {
  const { t } = useTranslation();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  useSearchKey(input, true);
  return (
    <div className="flex flex-col gap-1 border-b p-2">
      <label htmlFor={id} className="sr-only">
        {t('workflowEditor.palette.search')}
      </label>
      <div className="flex items-center gap-1.5 rounded-md border bg-background px-2">
        <Search aria-hidden className="size-3.5 text-muted-foreground" />
        <input
          ref={input}
          id={id}
          type="search"
          data-palette-search
          value={query}
          placeholder={t('workflowEditor.palette.searchHint')}
          onChange={(event) => {
            onQuery(event.target.value);
          }}
          className="h-8 w-full bg-transparent text-ui outline-none"
        />
      </div>
      <p className="text-ui-xs text-muted-foreground">
        {after === null
          ? t('workflowEditor.palette.atEnd')
          : t('workflowEditor.palette.afterStep', { step: after })}
      </p>
    </div>
  );
}

/** The tab of the steps: the search, the groups of the categories and what this installation lacks. */
function StepsTab(props: {
  readonly actions: readonly WorkflowAction[];
  readonly after: string | null;
  readonly folded: boolean;
  readonly ready: boolean;
  onAdd(action: WorkflowAction): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const found = useMemo(() => actionsFound(t, props.actions, query), [props.actions, query, t]);
  const available = found.filter((action) => action.available);
  const unavailable = found.filter((action) => !action.available);

  return (
    <>
      {!props.folded && <PaletteSearch query={query} onQuery={setQuery} after={props.after} />}
      <div className="min-h-0 flex-1 overflow-y-auto p-1">
        {found.length === 0 && (
          <p className="p-2 text-ui-sm text-muted-foreground">
            {t('workflowEditor.palette.nothing')}
          </p>
        )}
        {GROUPS.map((group) => (
          <Group
            key={group}
            group={group}
            actions={available.filter((action) => categoryOf(action.node) === group)}
            folded={props.folded}
            ready={props.ready}
            onAdd={props.onAdd}
          />
        ))}
        {unavailable.length > 0 && !props.folded && (
          <details className="mt-1">
            <summary className="cursor-pointer px-1.5 py-1 text-ui-xs uppercase text-muted-foreground">
              {t('workflowEditor.palette.notHere', { count: unavailable.length })}
            </summary>
            <ul className="flex flex-col">
              {unavailable.map((action) => (
                <Item
                  key={action.action}
                  action={action}
                  folded={false}
                  onAdd={props.onAdd}
                  ready={props.ready}
                />
              ))}
            </ul>
          </details>
        )}
      </div>
    </>
  );
}

/** One group of the palette: its title, and its actions. */
function Group(props: {
  readonly group: StepCategory;
  readonly actions: readonly WorkflowAction[];
  readonly folded: boolean;
  readonly ready: boolean;
  onAdd(action: WorkflowAction): void;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  if (props.actions.length === 0) {
    return null;
  }
  return (
    <div role="group" aria-label={t(GROUP_KEYS[props.group])} className="mb-2">
      {!props.folded && (
        <h4 className="px-1.5 py-1 text-ui-xs uppercase text-muted-foreground">
          {t(GROUP_KEYS[props.group])}
        </h4>
      )}
      <ul className="flex flex-col">
        {props.actions.map((action) => (
          <Item
            key={action.action}
            action={action}
            folded={props.folded}
            onAdd={props.onAdd}
            ready={props.ready}
          />
        ))}
      </ul>
    </div>
  );
}
