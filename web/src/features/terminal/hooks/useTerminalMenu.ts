import { ClipboardPaste, Copy, Eraser, Search, TextSelect } from 'lucide-react';

import type { ContextMenuAction } from '@/shared/components/ContextMenuActionItems';
import { terminalController } from './terminal-controller';

/**
 * The terminal's own menu (plan 12, B-17, S-134): copy, paste, select all, clear and find — the same
 * actions as the keys, for whoever reaches for the mouse. A refused clipboard is said on the panel,
 * with what to do.
 */
export function useTerminalMenu(folder: string, key: string): readonly ContextMenuAction[] {
  const controller = terminalController(folder);
  const runtime = (): ReturnType<typeof controller.runtime> => controller.runtime(key);

  return [
    {
      id: 'copy',
      labelKey: 'terminal.menu.copy',
      icon: Copy,
      disabled: false,
      run: () => runtime()?.copy(),
    },
    {
      id: 'paste',
      labelKey: 'terminal.menu.paste',
      icon: ClipboardPaste,
      disabled: false,
      run: () => runtime()?.pasteFromClipboard(),
    },
    {
      id: 'selectAll',
      labelKey: 'terminal.menu.selectAll',
      icon: TextSelect,
      disabled: false,
      run: () => runtime()?.selectAll(),
    },
    {
      id: 'clear',
      labelKey: 'terminal.menu.clear',
      icon: Eraser,
      disabled: false,
      run: () => runtime()?.clear(),
    },
    {
      id: 'find',
      labelKey: 'terminal.menu.find',
      icon: Search,
      disabled: false,
      run: () => {
        controller.store.setState({ findOpen: key });
      },
    },
  ];
}
