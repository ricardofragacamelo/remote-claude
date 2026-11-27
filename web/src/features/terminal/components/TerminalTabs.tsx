import { Ellipsis } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Ref } from 'react';
import { useTranslation } from 'react-i18next';

import { MenuTrigger } from '@/shared/components/MenuTrigger';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/shared/components/ui/dropdown-menu';
import { cn } from '@/shared/lib/utils';
import { COLOR_CLASS, ICONS, terminalName } from '../lib/terminal-names';
import type { TerminalsPanel } from '../hooks/useTerminals';
import { TERMINAL_COLORS, TERMINAL_ICONS } from '../types/terminal';
import type { PanelTerminal, TerminalColor, TerminalIcon } from '../types/terminal';
import { MENU_ICON_BUTTON } from './TerminalToolbar';

export interface TerminalTabsProps {
  readonly panel: TerminalsPanel;
  readonly ref?: Ref<HTMLDivElement>;
}

/**
 * The terminals of the folder tab, one entry each (plan 12, B-18): pick one, rename it, give it an
 * icon and a colour — kept while it lives —, split beside it or kill it. Its title follows the
 * shell's until it is renamed (S-138). A column beside the terminals from `md` up, a row that wraps
 * below it — never a page that scrolls sideways (S-142).
 */
export function TerminalTabs({ panel, ref }: TerminalTabsProps): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <div
      ref={ref}
      role="group"
      aria-label={t('terminal.tabs.label')}
      className="flex shrink-0 flex-wrap gap-0.5 border-b border-border p-1 md:w-48 md:flex-col md:flex-nowrap md:overflow-y-auto md:border-b-0 md:border-l"
    >
      {panel.terminals.map((terminal) => (
        <TerminalTab
          key={terminal.key}
          terminal={terminal}
          active={terminal.key === panel.active?.key}
          panel={panel}
        />
      ))}
    </div>
  );
}

interface TerminalTabProps {
  readonly terminal: PanelTerminal;
  readonly active: boolean;
  readonly panel: TerminalsPanel;
}

function TerminalTab({ terminal, active, panel }: TerminalTabProps): React.JSX.Element {
  const { t } = useTranslation();
  const [renaming, setRenaming] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const renameAfterMenu = useRef(false);

  // A rename starts where the person was looking: the field takes the focus.
  useEffect(() => {
    if (renaming) field.current?.focus();
  }, [renaming]);
  const name = terminalName(terminal) ?? t('terminal.tab.untitled');
  const Icon = ICONS[terminal.icon];
  const actions = t('terminal.tab.actions', { name });

  const status =
    terminal.status === 'exited'
      ? t('terminal.tab.exited')
      : terminal.status === 'detached'
        ? t('terminal.tab.detached')
        : null;

  const label = renaming ? (
    <input
      ref={field}
      aria-label={t('terminal.tab.renameField')}
      defaultValue={terminal.name ?? ''}
      placeholder={terminal.title ?? terminal.profile ?? ''}
      className="h-row min-w-0 flex-1 rounded-sm border border-border bg-background px-1 text-ui"
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          panel.rename(terminal.key, event.currentTarget.value);
          setRenaming(false);
        } else if (event.key === 'Escape') {
          setRenaming(false);
        }
      }}
      onBlur={(event) => {
        panel.rename(terminal.key, event.currentTarget.value);
        setRenaming(false);
      }}
    />
  ) : (
    <button
      type="button"
      aria-current={active}
      className="flex min-h-touch min-w-0 flex-1 items-center gap-1.5 px-2 text-left md:min-h-row"
      onClick={() => {
        panel.activate(terminal.key);
      }}
      onDoubleClick={() => {
        setRenaming(true);
      }}
    >
      <Icon className={cn('size-4 shrink-0', COLOR_CLASS[terminal.color])} aria-hidden />
      <span className="truncate">{name}</span>
      {status !== null && (
        <span className="shrink-0 text-ui-xs text-muted-foreground">{status}</span>
      )}
    </button>
  );

  return (
    <div
      className={cn(
        'group flex min-w-0 items-center rounded-sm text-ui',
        active && 'bg-accent text-accent-foreground',
      )}
    >
      {label}
      <DropdownMenu>
        <MenuTrigger label={actions}>
          <button type="button" aria-label={actions} className={MENU_ICON_BUTTON}>
            <Ellipsis className="size-4" aria-hidden />
          </button>
        </MenuTrigger>
        <DropdownMenuContent
          align="end"
          // A rename starts once the menu is gone, with the focus in its field — not on the trigger.
          onCloseAutoFocus={(event) => {
            if (renameAfterMenu.current) {
              renameAfterMenu.current = false;
              event.preventDefault();
              setRenaming(true);
            }
          }}
        >
          <DropdownMenuItem
            onSelect={() => {
              renameAfterMenu.current = true;
            }}
          >
            {t('terminal.tab.rename')}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>{t('terminal.tab.icon')}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={terminal.icon}
            onValueChange={(value) => {
              panel.restyle(terminal.key, { icon: value as TerminalIcon });
            }}
          >
            {TERMINAL_ICONS.map((icon) => (
              <DropdownMenuRadioItem key={icon} value={icon}>
                {t(`terminal.icon.${icon}`)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>{t('terminal.tab.color')}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={terminal.color}
            onValueChange={(value) => {
              panel.restyle(terminal.key, { color: value as TerminalColor });
            }}
          >
            {TERMINAL_COLORS.map((color) => (
              <DropdownMenuRadioItem key={color} value={color}>
                {t(`terminal.color.${color}`)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => {
              panel.split(terminal.key);
            }}
          >
            {t('terminal.toolbar.split')}
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              panel.close(terminal.key);
            }}
          >
            {t('terminal.toolbar.kill')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
