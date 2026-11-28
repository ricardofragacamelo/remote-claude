import { Bug } from 'lucide-react';

import { useCommands } from '@/features/commands';
import { useBrowserDebug } from './useBrowserDebug';

/**
 * "Logs: debug in this browser", from the palette (plan 18, B-22, S-78) — for anybody on the logs
 * screen, operator or not, the same action as its button.
 */
export function useBrowserDebugCommand(): void {
  const debug = useBrowserDebug();

  useCommands([
    {
      id: 'logs.browserDebug',
      labelKey: 'diagnostics.logsCommand.browserDebug',
      category: 'view',
      icon: Bug,
      run: debug.toggle,
    },
  ]);
}
