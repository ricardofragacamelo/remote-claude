import {
  ArrowDown,
  ArrowUp,
  Download,
  FilterX,
  Gauge,
  ListTree,
  Radio,
  Search,
  X,
} from 'lucide-react';

import { useCommands } from '@/features/commands';
import { lineInFocus } from '../lib/log-focus';

/** The commands of the logs screen with a shortcut, in the order its help lists them. */
export const LOG_SHORTCUT_COMMANDS = [
  'logs.focusSearch',
  'logs.toggleFollow',
  'logs.nextLine',
  'logs.previousLine',
  'logs.expandLine',
  'logs.closeTrace',
] as const;

/** What the commands read from the screen, and what they ask it for. */
export interface LogCommandsInput {
  /** How many rows the list has. */
  readonly count: number;
  readonly hasFilters: boolean;
  readonly traceOpen: boolean;
  focusSearch(): void;
  toggleFollow(): void;
  focusLine(index: number): void;
  toggleLine(index: number): void;
  closeTrace(): void;
  clearFilters(): void;
  exportView(): void;
  setBackendLevel(): void;
}

/** The line the arrows move to from the one in focus — none past either end, or from no line. */
function stepFrom(delta: number, count: number): number | null {
  const at = lineInFocus();
  const next = at === null ? -1 : at + delta;

  return next >= 0 && next < count ? next : null;
}

/** Moves the focus a line up or down — nowhere past either end. */
function moveFocus(input: LogCommandsInput, delta: number): void {
  const next = stepFrom(delta, input.count);
  if (next !== null) input.focusLine(next);
}

/**
 * The shortcuts and palette commands of the logs screen (plan 18, B-22, B-23, S-78, S-82), while it
 * is on screen: `/` searches, `F` switches following, the arrows walk the lines, `Enter` opens the
 * one in focus, `Esc` closes the chain of a trace; and, from the palette, "clear filters", "export"
 * and "set the backend level" — each the same action as its button.
 */
export function useLogCommands(input: LogCommandsInput): void {
  useCommands([
    {
      id: 'logs.focusSearch',
      keys: [{ key: '/', context: 'global' }],
      labelKey: 'diagnostics.logsCommand.focusSearch',
      category: 'view',
      icon: Search,
      run: input.focusSearch,
    },
    {
      id: 'logs.toggleFollow',
      keys: [{ key: 'F', context: 'global' }],
      labelKey: 'diagnostics.logsCommand.follow',
      category: 'view',
      icon: Radio,
      run: input.toggleFollow,
    },
    {
      id: 'logs.nextLine',
      keys: [{ key: 'ArrowDown', context: 'global' }],
      labelKey: 'diagnostics.logsCommand.nextLine',
      category: 'view',
      icon: ArrowDown,
      when: () => stepFrom(1, input.count) !== null,
      run: () => {
        moveFocus(input, 1);
      },
    },
    {
      id: 'logs.previousLine',
      keys: [{ key: 'ArrowUp', context: 'global' }],
      labelKey: 'diagnostics.logsCommand.previousLine',
      category: 'view',
      icon: ArrowUp,
      when: () => stepFrom(-1, input.count) !== null,
      run: () => {
        moveFocus(input, -1);
      },
    },
    {
      id: 'logs.expandLine',
      keys: [{ key: 'Enter', context: 'global' }],
      labelKey: 'diagnostics.logsCommand.expandLine',
      category: 'view',
      icon: ListTree,
      when: () => lineInFocus() !== null,
      run: () => {
        const line = lineInFocus();
        if (line !== null) input.toggleLine(line);
      },
    },
    {
      id: 'logs.closeTrace',
      keys: [{ key: 'Escape', context: 'global' }],
      labelKey: 'diagnostics.logsCommand.closeTrace',
      category: 'view',
      icon: X,
      when: () => input.traceOpen,
      run: input.closeTrace,
    },
    {
      id: 'logs.clearFilters',
      labelKey: 'diagnostics.logsCommand.clearFilters',
      category: 'view',
      icon: FilterX,
      when: () => input.hasFilters,
      run: input.clearFilters,
    },
    {
      id: 'logs.export',
      labelKey: 'diagnostics.logsCommand.export',
      category: 'view',
      icon: Download,
      run: input.exportView,
    },
    {
      id: 'logs.setBackendLevel',
      labelKey: 'diagnostics.logsCommand.setBackendLevel',
      category: 'view',
      icon: Gauge,
      run: input.setBackendLevel,
    },
  ]);
}
