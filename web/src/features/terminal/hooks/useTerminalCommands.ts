import {
  BookOpenText,
  ChevronDown,
  ChevronUp,
  Columns2,
  Eraser,
  Maximize2,
  MessageSquarePlus,
  Play,
  Plus,
  Search,
  SquareTerminal,
  TextSelect,
  Trash2,
} from 'lucide-react';
import { useStore } from 'zustand';

import { useCommands } from '@/features/commands';
import type { CommandDeclaration } from '@/features/commands';
import { activeSelectionText } from '@/features/editor';
import { folderTabStore } from '@/features/workbench';
import { besideOf, terminalController } from './terminal-controller';
import { useSendToAgent } from './useSendToAgent';

/** The id of the terminal's tab of the bottom panel, and of the Output's. */
export const TERMINAL_TAB = 'terminal';
export const OUTPUT_TAB = 'output';

/** Types the editor's selection into the folder's terminal — opening one when there is none (S-149). */
export function runSelectionInTerminal(folder: string): void {
  const text = activeSelectionText(folder);

  if (text === null || text === '') {
    return;
  }

  folderTabStore(folder).getState().showPanel(TERMINAL_TAB);
  void terminalController(folder).runInTerminal(text);
}

/**
 * The terminal's commands, in the palette and on their keys while the folder's workbench is on
 * screen (plan 12, B-22, S-161). The ones that must work with the focus in the shell — the toggle,
 * new and split — fire from it; every other key goes to the shell.
 */
export function useTerminalCommands(folder: string): void {
  const controller = terminalController(folder);
  const active = useStore(controller.store, (state) => state.active);
  const integrated = useStore(controller.store, (state) =>
    state.active === null ? false : state.marks[state.active] !== undefined,
  );
  const toAgent = useSendToAgent(folder);
  const tab = (): ReturnType<ReturnType<typeof folderTabStore>['getState']> =>
    folderTabStore(folder).getState();
  const hasActive = (): boolean => active !== null;
  const showTerminal = (): void => {
    tab().showPanel(TERMINAL_TAB);
  };
  const onActive = (act: (key: string) => void) => (): void => {
    showTerminal();
    if (active !== null) act(active);
  };

  const declarations: readonly CommandDeclaration[] = [
    {
      id: 'terminal.togglePanel',
      labelKey: 'command.terminal.togglePanel',
      category: 'view',
      icon: SquareTerminal,
      run: () => {
        const state = tab();

        if (state.panelOpen && (state.panelTab ?? TERMINAL_TAB) === TERMINAL_TAB) {
          state.togglePanel();
          return;
        }

        showTerminal();
        controller.activeRuntime()?.focus();
      },
      keys: [{ key: 'Ctrl+`', context: 'workbench', allowInInput: true }],
    },
    {
      id: 'terminal.new',
      labelKey: 'command.terminal.new',
      category: 'view',
      icon: Plus,
      run: () => {
        showTerminal();
        void controller.open();
      },
      keys: [{ key: 'Mod+Alt+T', context: 'workbench', allowInInput: true }],
    },
    {
      id: 'terminal.split',
      labelKey: 'command.terminal.split',
      category: 'view',
      icon: Columns2,
      when: hasActive,
      run: () => {
        showTerminal();
        void controller.open(besideOf(active));
      },
      keys: [{ key: 'Mod+Shift+5', context: 'workbench', allowInInput: true }],
    },
    {
      id: 'terminal.find',
      labelKey: 'command.terminal.find',
      category: 'view',
      icon: Search,
      when: hasActive,
      run: onActive((key) => {
        controller.store.setState({ findOpen: key });
      }),
    },
    {
      id: 'terminal.previousCommand',
      labelKey: 'command.terminal.previousCommand',
      category: 'go',
      icon: ChevronUp,
      when: () => integrated,
      run: onActive((key) => controller.runtime(key)?.goToCommand('previous')),
    },
    {
      id: 'terminal.nextCommand',
      labelKey: 'command.terminal.nextCommand',
      category: 'go',
      icon: ChevronDown,
      when: () => integrated,
      run: onActive((key) => controller.runtime(key)?.goToCommand('next')),
    },
    {
      id: 'terminal.accessibleView',
      labelKey: 'command.terminal.accessibleView',
      category: 'view',
      icon: BookOpenText,
      when: hasActive,
      run: onActive(() => {
        controller.store.setState({ bufferOpen: true });
      }),
    },
    {
      id: 'terminal.clear',
      labelKey: 'command.terminal.clear',
      category: 'view',
      icon: Eraser,
      when: hasActive,
      run: onActive((key) => controller.runtime(key)?.clear()),
    },
    {
      id: 'terminal.selectAll',
      labelKey: 'command.terminal.selectAll',
      category: 'view',
      icon: TextSelect,
      when: hasActive,
      run: onActive((key) => controller.runtime(key)?.selectAll()),
    },
    {
      id: 'terminal.kill',
      labelKey: 'command.terminal.kill',
      category: 'view',
      icon: Trash2,
      when: hasActive,
      run: onActive((key) => {
        controller.close(key);
      }),
    },
    {
      id: 'terminal.toggleMaximized',
      labelKey: 'command.terminal.toggleMaximized',
      category: 'view',
      icon: Maximize2,
      run: () => {
        const maximized = tab().panelMaximized;
        showTerminal();
        tab().setPanelMaximized(!maximized);
      },
    },
    {
      id: 'terminal.sendToAgent',
      labelKey: 'command.terminal.sendToAgent',
      labelParams: { agent: toAgent.agent },
      category: 'view',
      icon: MessageSquarePlus,
      when: hasActive,
      run: () => {
        toAgent.send();
      },
    },
    {
      id: 'terminal.runSelection',
      labelKey: 'command.terminal.runSelection',
      category: 'view',
      icon: Play,
      when: () => (activeSelectionText(folder) ?? '') !== '',
      run: () => {
        runSelectionInTerminal(folder);
      },
    },
    {
      id: 'terminal.showOutput',
      labelKey: 'command.terminal.showOutput',
      category: 'view',
      run: () => {
        tab().showPanel(OUTPUT_TAB);
      },
    },
  ];

  useCommands(declarations);
}
