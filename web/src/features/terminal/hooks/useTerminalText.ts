import { useMemo } from 'react';

import { terminalController } from './terminal-controller';

/** The scrollback of the folder's active terminal as text — read while `open`, for the accessible view. */
export function useTerminalText(folder: string, open: boolean): string {
  return useMemo(
    () => (open ? (terminalController(folder).activeRuntime()?.text() ?? '') : ''),
    [folder, open],
  );
}
