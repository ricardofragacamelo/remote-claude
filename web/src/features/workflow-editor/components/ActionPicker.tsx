import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowAction } from '@remote-claude/contracts';

import { CATEGORY_LOOKS, KIND_LOOKS, categoryOf } from '@/features/workflow-flow';
import type { InsertAt } from '@/features/workflow-flow';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { cn } from '@/shared/lib/utils';
import { actionsFound, catalogText } from '../lib/catalog-text';

/**
 * What the "+" of a link opens (plan 40, B-07; D-07): the actions this installation runs, found by the
 * same search as the palette's; choosing one puts its step on the link.
 */
export function ActionPicker({
  actions,
  onPick,
}: {
  readonly actions: readonly WorkflowAction[];
  onPick(action: WorkflowAction): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const found = useMemo(
    () =>
      actionsFound(
        t,
        actions.filter((action) => action.available),
        query,
      ),
    [actions, query, t],
  );

  return (
    <DropdownMenuContent align="center" className="max-h-80 w-64 overflow-y-auto">
      <input
        type="search"
        value={query}
        aria-label={t('workflowEditor.picker.search')}
        placeholder={t('workflowEditor.palette.searchHint')}
        onChange={(event) => {
          setQuery(event.target.value);
        }}
        // The menu reads letters to jump among its items: the search keeps its own keys.
        onKeyDown={(event) => {
          if (event.key !== 'Escape' && event.key !== 'ArrowDown') {
            event.stopPropagation();
          }
        }}
        className="mb-1 h-8 w-full rounded-md border bg-background px-2 text-ui outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      {found.length === 0 && (
        <p className="p-2 text-ui-sm text-muted-foreground">
          {t('workflowEditor.palette.nothing')}
        </p>
      )}
      {found.map((action) => {
        const Icon =
          KIND_LOOKS[action.node as keyof typeof KIND_LOOKS]?.icon ?? KIND_LOOKS.step.icon;
        return (
          <DropdownMenuItem
            key={action.action}
            onSelect={() => {
              onPick(action);
            }}
          >
            <span
              className={cn(
                'flex size-6 shrink-0 items-center justify-center rounded',
                CATEGORY_LOOKS[categoryOf(action.node)].tile,
              )}
            >
              <Icon aria-hidden className="size-3.5" />
            </span>
            {catalogText(t, action.labelKey)}
          </DropdownMenuItem>
        );
      })}
    </DropdownMenuContent>
  );
}

/**
 * The list of actions of the "+" of a link, open at the point of the screen it was pressed at (plan 40,
 * B-07): its own place outside the drawing, so a link drawn anew never closes it.
 */
export function InsertMenu({
  at,
  actions,
  onPick,
  onClose,
}: {
  readonly at: InsertAt;
  readonly actions: readonly WorkflowAction[];
  onPick(action: WorkflowAction): void;
  onClose(): void;
}): React.JSX.Element {
  return (
    <DropdownMenu
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <DropdownMenuTrigger asChild>
        {/* The box of the "+": the list goes below it or above it, never over it. */}
        <span
          aria-hidden
          className="pointer-events-none fixed w-px"
          style={{ left: at.x, top: at.y - (at.height ?? 0), height: Math.max(1, at.height ?? 0) }}
        />
      </DropdownMenuTrigger>
      <ActionPicker actions={actions} onPick={onPick} />
    </DropdownMenu>
  );
}
