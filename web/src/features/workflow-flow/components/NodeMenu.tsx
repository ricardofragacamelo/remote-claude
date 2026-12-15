import { useEffect, useRef, useState } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { cn } from '@/shared/lib/utils';
import type { NodeMenuItem } from '../types/flow';

/**
 * The menu of a node (plan 40, B-08): the ⋯ of the node, the right click and the menu key open the
 * same items — each with its shortcut beside it. [opener] is how the node asks it to open from a key
 * or a right click; it gives the focus to the first item.
 */
export function NodeMenu({
  name,
  items,
  opener,
  visible,
}: {
  readonly name: string;
  readonly items: readonly NodeMenuItem[];
  readonly opener: { readonly count: number };
  readonly visible: boolean;
}): React.JSX.Element {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const asked = useRef(opener.count);

  // A right click or the menu key on the node opens it — once per ask.
  useEffect(() => {
    if (opener.count !== asked.current) {
      asked.current = opener.count;
      setOpen(true);
    }
  }, [opener.count]);

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={t('workflowFlow.node.menu', { name })}
          onClick={(event) => {
            event.stopPropagation();
          }}
          onDoubleClick={(event) => {
            event.stopPropagation();
          }}
          className={cn(
            'nodrag flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground',
            'hover:bg-accent focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring',
            visible || open ? 'opacity-100' : 'opacity-0 group-hover:opacity-100',
          )}
        >
          <MoreHorizontal aria-hidden className="size-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {items.map((item) => (
          <DropdownMenuItem
            key={item.key}
            disabled={item.disabled === true}
            className={cn(item.destructive === true && 'text-destructive')}
            onSelect={() => {
              item.onSelect();
            }}
          >
            {item.label}
            {item.shortcut !== undefined && (
              <kbd className="ml-auto pl-4 font-mono text-ui-xs text-muted-foreground">
                {item.shortcut}
              </kbd>
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * The name of a step edited where it is drawn (plan 40, B-08): Enter gives it, Esc gives it up, and
 * leaving the field gives what was typed.
 */
export function RenameField({
  name,
  onDone,
}: {
  readonly name: string;
  onDone(name: string | null): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const field = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  useEffect(() => {
    field.current?.select();
  }, []);
  const finish = (value: string | null): void => {
    if (!done.current) {
      done.current = true;
      onDone(value);
    }
  };
  return (
    <input
      ref={field}
      // eslint-disable-next-line jsx-a11y/no-autofocus -- the field is the gesture of F2: it is drawn to be typed in
      autoFocus
      defaultValue={name}
      aria-label={t('workflowFlow.node.rename', { name })}
      maxLength={64}
      onClick={(event) => {
        event.stopPropagation();
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Enter') {
          finish(event.currentTarget.value);
        } else if (event.key === 'Escape') {
          finish(null);
        }
      }}
      onBlur={(event) => {
        finish(event.currentTarget.value);
      }}
      className="nodrag h-6 w-full min-w-0 rounded border bg-background px-1 font-ui-strong outline-none focus-visible:ring-2 focus-visible:ring-ring"
    />
  );
}
