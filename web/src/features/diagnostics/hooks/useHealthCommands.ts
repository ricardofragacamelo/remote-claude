import { RefreshCw } from 'lucide-react';

import { useCommands } from '@/features/commands';

/** The commands of the health screen with a shortcut, in the order its help lists them. */
export const HEALTH_SHORTCUT_COMMANDS = ['health.checkAgain'] as const;

/**
 * The shortcut and palette command of the health screen (plan 18, B-31), while it is on screen:
 * `R` checks every item again — the same action as the button of the summary. Opening the help is the
 * shell's own `help.show`, which every screen with a frame lists.
 */
export function useHealthCommands(checkAgain: () => void, running: boolean): void {
  useCommands([
    {
      id: 'health.checkAgain',
      keys: [{ key: 'R', context: 'global' }],
      labelKey: 'diagnostics.health.commandCheckAgain',
      category: 'view',
      icon: RefreshCw,
      when: () => !running,
      run: checkAgain,
    },
  ]);
}
