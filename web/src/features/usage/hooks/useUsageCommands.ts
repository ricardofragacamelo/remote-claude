import { Download, PiggyBank, Settings2, Table2 } from 'lucide-react';

import { useCommands } from '@/features/commands';

/** The commands of the usage screen with a shortcut, in the order its help lists them. */
export const USAGE_SHORTCUT_COMMANDS = [
  'navigation.usage',
  'usage.export',
  'usage.newBudget',
] as const;

/** What the commands of the screen act on. */
export interface UsageCommandsInput {
  /** Whether there is a period to export — not while it is invalid. */
  readonly canExport: boolean;
  exportAs(level: 'turn' | 'day'): void;
  toggleTable(): void;
  openSettings(): void;

  /** The budgets tab, with the panel of a new budget open (B-28, D-33). */
  newBudget(): void;
}

/**
 * The commands of the usage screen (plan 16, B-22, S-85), registered while it is mounted: "Usage:
 * export CSV" — `Mod+K X` — and by day, "Usage: view as table", the settings of the screen and
 * "Usage: new budget" — `Mod+K B` (F3, D-33).
 * "Usage: open" is the place of the screen in the navigation, with its own shortcut, everywhere.
 */
export function useUsageCommands(input: UsageCommandsInput): void {
  useCommands([
    {
      id: 'usage.export',
      labelKey: 'usage.command.export',
      category: 'file',
      icon: Download,
      when: () => input.canExport,
      run: () => {
        input.exportAs('turn');
      },
      keys: [{ key: 'Mod+K X', context: 'global' }],
    },
    {
      id: 'usage.exportByDay',
      labelKey: 'usage.command.exportByDay',
      category: 'file',
      icon: Download,
      when: () => input.canExport,
      run: () => {
        input.exportAs('day');
      },
    },
    {
      id: 'usage.viewAsTable',
      labelKey: 'usage.command.viewAsTable',
      category: 'view',
      icon: Table2,
      run: input.toggleTable,
    },
    {
      id: 'usage.settings',
      labelKey: 'usage.command.settings',
      category: 'preferences',
      icon: Settings2,
      run: input.openSettings,
    },
    {
      id: 'usage.newBudget',
      labelKey: 'usage.command.newBudget',
      category: 'preferences',
      icon: PiggyBank,
      run: input.newBudget,
      keys: [{ key: 'Mod+K B', context: 'global' }],
    },
  ]);
}
