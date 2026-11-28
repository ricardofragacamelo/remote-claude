import { Ban, Braces, Copy, Filter, GitBranch, Waypoints } from 'lucide-react';

import type { ContextMenuAction } from '@/shared/components/ContextMenuActionItems';
import { lineJson, lineObject } from './log-format';
import type { LogEntry } from '../types/logs';

/** What the menu of a line does with it — the screen's own actions. */
export interface LineActionHandlers {
  copy(text: string): void;
  filterTrace(traceId: string): void;
  filterModule(module: string): void;
  filterOp(op: string): void;
  excludeModule(module: string): void;
  openTrace(traceId: string): void;
}

/**
 * The context menu of a line (plan 18, B-22, S-77): copy it — as one line of JSON, or as the whole
 * structured line —, filter the list by its trace, its module or its operation, leave its module out,
 * and open the chain of its trace. What the line does not carry is there, disabled.
 */
export function lineActions(entry: LogEntry, handlers: LineActionHandlers): ContextMenuAction[] {
  const { traceId, module, op } = entry;

  return [
    {
      id: 'copyLine',
      labelKey: 'diagnostics.logsMenu.copyLine',
      icon: Copy,
      disabled: false,
      run: () => {
        handlers.copy(lineJson(entry));
      },
    },
    {
      id: 'copyJson',
      labelKey: 'diagnostics.logsMenu.copyJson',
      icon: Braces,
      disabled: false,
      run: () => {
        handlers.copy(JSON.stringify(lineObject(entry), null, 2));
      },
    },
    {
      id: 'filterTrace',
      labelKey: 'diagnostics.logsMenu.filterTrace',
      icon: Filter,
      disabled: traceId === undefined,
      run: () => {
        if (traceId !== undefined) handlers.filterTrace(traceId);
      },
    },
    {
      id: 'filterModule',
      labelKey: 'diagnostics.logsMenu.filterModule',
      icon: Filter,
      disabled: module === undefined,
      run: () => {
        if (module !== undefined) handlers.filterModule(module);
      },
    },
    {
      id: 'filterOp',
      labelKey: 'diagnostics.logsMenu.filterOp',
      icon: GitBranch,
      disabled: op === undefined,
      run: () => {
        if (op !== undefined) handlers.filterOp(op);
      },
    },
    {
      id: 'excludeModule',
      labelKey: 'diagnostics.logsMenu.excludeModule',
      icon: Ban,
      disabled: module === undefined,
      run: () => {
        if (module !== undefined) handlers.excludeModule(module);
      },
    },
    {
      id: 'openTrace',
      labelKey: 'diagnostics.logsMenu.openTrace',
      icon: Waypoints,
      disabled: traceId === undefined,
      run: () => {
        if (traceId !== undefined) handlers.openTrace(traceId);
      },
    },
  ];
}
