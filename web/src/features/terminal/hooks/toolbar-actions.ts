import {
  BookOpenText,
  ChevronDown,
  ChevronUp,
  Columns2,
  Copy,
  Eraser,
  ListChecks,
  MessageSquarePlus,
  Search,
  TextSelect,
  Trash2,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import type { SendToAgent } from './useSendToAgent';
import type { TerminalsPanel } from './useTerminals';

/** One icon control of the terminal's toolbar. */
export interface ToolbarAction {
  /** Its name and tooltip — `{agent}` is the agent's display name. */
  readonly labelKey: string;
  readonly icon: LucideIcon;
  readonly disabled: boolean;
  run(): void;
}

/**
 * The toolbar's controls on the active terminal (plan 12, B-18, B-19): split, find, clear, select
 * all, send to the agent, the command marks — only when the shell sends them (S-147) —, the
 * accessible view and kill. Without a terminal they are there, disabled.
 */
export function toolbarActions(
  panel: TerminalsPanel,
  disabled: boolean,
  toAgent: SendToAgent,
): readonly ToolbarAction[] {
  const none = panel.active === null;
  const noCommands = panel.commands.length === 0;
  const action = (
    labelKey: string,
    icon: LucideIcon,
    off: boolean,
    run: () => void,
  ): ToolbarAction => ({
    labelKey,
    icon,
    disabled: off,
    run,
  });
  const marks = panel.integrated
    ? [
        action('terminal.toolbar.previousCommand', ChevronUp, noCommands, () => {
          panel.goToCommand('previous');
        }),
        action('terminal.toolbar.nextCommand', ChevronDown, noCommands, () => {
          panel.goToCommand('next');
        }),
        action('terminal.toolbar.selectCommand', ListChecks, noCommands, panel.selectCommandOutput),
        action('terminal.toolbar.copyCommand', Copy, noCommands, panel.copyCommand),
      ]
    : [];

  return [
    action('terminal.toolbar.split', Columns2, disabled || none, () => {
      panel.split();
    }),
    action('terminal.toolbar.find', Search, none, panel.openFind),
    action('terminal.toolbar.clear', Eraser, none, panel.clear),
    action('terminal.toolbar.selectAll', TextSelect, none, panel.selectAll),
    action('terminal.toolbar.sendToAgent', MessageSquarePlus, none, () => {
      toAgent.send();
    }),
    ...marks,
    action('terminal.toolbar.accessibleView', BookOpenText, none, () => {
      panel.setBufferOpen(true);
    }),
    action('terminal.toolbar.kill', Trash2, none, panel.kill),
  ];
}
