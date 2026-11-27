import { CircleHelp, Maximize2, Minimize2, Plus, SquareChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { MenuTrigger } from '@/shared/components/MenuTrigger';
import { IconButton } from '@/shared/components/IconButton';
import {
  DropdownMenuItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenu,
} from '@/shared/components/ui/dropdown-menu';
import { useSendToAgent } from '../hooks/useSendToAgent';
import { useTerminalProfiles } from '../hooks/useTerminalProfiles';
import { toolbarActions } from '../hooks/toolbar-actions';
import type { TerminalsPanel } from '../hooks/useTerminals';

export interface TerminalToolbarProps {
  readonly folder: string;
  readonly panel: TerminalsPanel;
  readonly disabled: boolean;
}

/** The look of an icon control that opens a menu — the same as an `IconButton`'s. */
export const MENU_ICON_BUTTON =
  'inline-flex size-touch shrink-0 items-center justify-center rounded-md transition-colors md:size-7 ' +
  'hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-50';

/**
 * The controls of the terminal tab — every one an icon with its name as a tooltip (S-160): new (and
 * new with a profile), split, find, clear, select all, send to the agent, the command marks when the
 * shell has them (S-147), the accessible view, kill, maximize or restore, and the help.
 */
export function TerminalToolbar({
  folder,
  panel,
  disabled,
}: TerminalToolbarProps): React.JSX.Element {
  const { t } = useTranslation();
  const { profiles } = useTerminalProfiles(!disabled);
  const toAgent = useSendToAgent(folder);
  const profileLabel = t('terminal.toolbar.newWithProfile');

  return (
    <div
      role="toolbar"
      aria-label={t('terminal.toolbar.label')}
      className="flex shrink-0 flex-wrap items-center gap-0.5 border-b border-border px-1"
    >
      <IconButton
        label={t('terminal.toolbar.new')}
        icon={Plus}
        disabled={disabled}
        onClick={() => {
          panel.open();
        }}
      />
      <DropdownMenu>
        <MenuTrigger label={profileLabel}>
          <button
            type="button"
            aria-label={profileLabel}
            className={MENU_ICON_BUTTON}
            disabled={disabled || profiles === undefined}
          >
            <SquareChevronDown className="size-4" aria-hidden />
          </button>
        </MenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuLabel>{t('terminal.toolbar.profiles')}</DropdownMenuLabel>
          {profiles?.profiles.map((profile) => (
            <DropdownMenuItem
              key={profile.name}
              onSelect={() => {
                panel.open(profile.name);
              }}
            >
              {profile.name === profiles.defaultProfile
                ? t('terminal.toolbar.profileDefault', { name: profile.name })
                : profile.name}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {toolbarActions(panel, disabled, toAgent).map((action) => (
        <IconButton
          key={action.labelKey}
          label={t(action.labelKey, { agent: toAgent.agent })}
          icon={action.icon}
          disabled={action.disabled}
          onClick={action.run}
        />
      ))}
      <span className="flex-1" />
      <IconButton
        label={panel.maximized ? t('terminal.toolbar.restore') : t('terminal.toolbar.maximize')}
        icon={panel.maximized ? Minimize2 : Maximize2}
        aria-pressed={panel.maximized}
        onClick={() => {
          panel.setMaximized(!panel.maximized);
        }}
      />
      <IconButton
        label={t('terminal.toolbar.help')}
        icon={CircleHelp}
        onClick={() => {
          panel.setHelpOpen(true);
        }}
      />
    </div>
  );
}
