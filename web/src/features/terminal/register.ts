import { SquareTerminal } from 'lucide-react';

import { editorContextActions } from '@/features/editor';
import { mentionProviders } from '@/features/session';
import type { ContextItem } from '@/features/session';
import { settingsSections } from '@/features/settings';
import { folderTabKeepers, panelTabs } from '@/features/workbench';
import type { FolderTabNotice } from '@/features/workbench';
import { OutputPanel } from './components/OutputPanel';
import { TerminalPanel } from './components/TerminalPanel';
import { TERMINAL_SETTING_OPTIONS, TerminalSettings } from './components/TerminalSettings';
import { existingController } from './hooks/terminal-controller';
import { OUTPUT_TAB, runSelectionInTerminal, TERMINAL_TAB } from './hooks/useTerminalCommands';
import { terminalName } from './lib/terminal-names';

let mentioned = 0;

/**
 * `@terminal` (plan 08's provider, plan 12's content, S-148): the selection of the folder's active
 * terminal — or its last lines — capped, as a `text` item labelled by the terminal. Nothing to give
 * without a terminal, or with an empty one.
 */
export function terminalMention(folder: string): readonly ContextItem[] | null {
  const controller = existingController(folder);
  const { terminals, active } = controller?.store.getState() ?? { terminals: [], active: null };
  const terminal = terminals.find((each) => each.key === active);
  const context = controller?.activeRuntime()?.context() ?? null;

  if (terminal === undefined || context === null) {
    return null;
  }

  mentioned += 1;
  return [
    {
      id: `terminal-${String(mentioned)}`,
      kind: 'text',
      source: 'terminal',
      label: terminalName(terminal) ?? terminal.key,
      content: context.content,
    },
  ];
}

/** What closing a folder tab does to its terminals — said in the question (S-141). */
export function closingNotice(folder: string): FolderTabNotice | null {
  const count =
    existingController(folder)
      ?.store.getState()
      .terminals.filter((terminal) => terminal.status !== 'exited').length ?? 0;

  return count === 0 ? null : { messageKey: 'terminal.closeFolder.notice', params: { count } };
}

/** The way to take the registration in place back out. */
let current: () => void = () => undefined;

/**
 * Puts the terminal in the places of the shell it fills (plan 12, F2), at load: the Terminal and
 * Output tabs of the bottom panel, Settings › Terminal, `@terminal`, "Run selection in terminal" in
 * the editor's menu, and what closing a folder tab says about its terminals.
 *
 * @returns the way to take it all back out
 */
export function registerTerminal(): () => void {
  current();
  const undo = [
    panelTabs.register({
      id: TERMINAL_TAB,
      position: 100,
      labelKey: 'terminal.panel.label',
      component: TerminalPanel,
    }),
    panelTabs.register({
      id: OUTPUT_TAB,
      position: 200,
      labelKey: 'terminal.output.label',
      component: OutputPanel,
    }),
    settingsSections.register({
      id: 'terminal',
      position: 320,
      labelKey: 'settings.section.terminal',
      icon: SquareTerminal,
      component: TerminalSettings,
      options: TERMINAL_SETTING_OPTIONS,
    }),
    mentionProviders.register({
      id: 'terminal.mention',
      position: 200,
      keyword: 'terminal',
      labelKey: 'terminal.mention.label',
      descriptionKey: 'terminal.mention.description',
      items: terminalMention,
    }),
    editorContextActions.register({
      id: 'terminal.runSelection',
      position: 100,
      labelKey: 'command.terminal.runSelection',
      run: runSelectionInTerminal,
    }),
    folderTabKeepers.register({
      id: 'terminal',
      position: 200,
      unsaved: () => [],
      notice: closingNotice,
    }),
  ];

  current = () => {
    for (const each of undo) {
      each();
    }
  };
  return current;
}

/** Takes the terminal back out of the shell — what a test does to see the shell without it. */
export function unregisterTerminal(): void {
  current();
}

registerTerminal();
